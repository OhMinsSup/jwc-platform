import type { SheetCell } from "./cells";

/**
 * 시트 마이그레이션 열 매핑 규칙과 배열 구조체(SoA) 실행기 (순수 함수).
 * 대상 열별 명령은 Uint32Array 한 칸에 [상위 3비트 오피코드 | 하위 29비트 인덱스]로 압축해 순회한다.
 */

export type MigratedCell = string | number;

export type SheetColumnMapping =
	| {
			kind: "same";
			sourceHeader: string;
			valueMap?: Readonly<Record<string, string>>;
			description?: string;
	  }
	| {
			kind: "rename";
			sourceHeader: string;
			valueMap?: Readonly<Record<string, string>>;
			description?: string;
	  }
	| {
			kind: "conditional_copy";
			sourceHeader: string;
			when: {
				header: string;
				match: "only" | "skip";
				values: readonly string[];
			};
			description: string;
	  }
	| {
			kind: "derive_choice";
			offerHeader?: string;
			offerValues: readonly string[];
			offerLabel: string;
			fallbackHeaders: readonly string[];
			fallbackLabel: string;
			description: string;
	  }
	| { kind: "empty"; description: string };

export const OP_EMPTY = 0;
export const OP_COPY = 1;
export const OP_COPY_MAP = 2;
export const OP_RENAME = 3;
export const OP_RENAME_MAP = 4;
export const OP_DERIVE_CHOICE = 5;
export const OP_COND_COPY_ONLY = 6;
export const OP_COND_COPY_SKIP = 7;

const OP_STRIDE = 0x20_00_00_00;

export function packMigrationOp(kind: number, payload: number): number {
	return kind * OP_STRIDE + payload;
}

function opKindOf(inst: number): number {
	return Math.floor(inst / OP_STRIDE);
}

function opPayloadOf(inst: number): number {
	return inst % OP_STRIDE;
}

export interface CondCopyRulesSoA {
	guardCol: Int32Array;
	guardValues: readonly (readonly string[])[];
	srcCol: Int32Array;
}

export interface DeriveRulesSoA {
	fallbackCols: Int32Array;
	fallbackEnds: Int32Array;
	fallbackLabels: string[];
	fallbackStarts: Int32Array;
	offerCol: Int32Array;
	offerLabels: string[];
	offerValues: readonly (readonly string[])[];
}

export interface CompiledMigrationProgram {
	condCopyRules: CondCopyRulesSoA;
	deriveRules: DeriveRulesSoA;
	/** 대상 열별 압축 명령: 상위 3비트 OP_* | 하위 29비트 원본 열 또는 규칙 슬롯 인덱스 */
	ops: Uint32Array;
	valueMaps: (Readonly<Record<string, string>> | undefined)[];
}

function isBlankCell(cell: SheetCell | undefined): boolean {
	if (cell === undefined) {
		return true;
	}
	return typeof cell === "string" ? cell.trim() === "" : false;
}

function cellText(cell: SheetCell | undefined): string {
	return cell === undefined ? "" : String(cell).trim();
}

function hasFallbackCell(
	cells: readonly SheetCell[],
	rules: DeriveRulesSoA,
	slot: number,
): boolean {
	const start = rules.fallbackStarts[slot] ?? 0;
	const end = rules.fallbackEnds[slot] ?? 0;
	for (let i = start; i < end; i += 1) {
		if (!isBlankCell(cells[rules.fallbackCols[i] ?? -1])) {
			return true;
		}
	}
	return false;
}

function evalDeriveRule(
	cells: readonly SheetCell[],
	rules: DeriveRulesSoA,
	slot: number,
): string {
	const offerRaw = cells[rules.offerCol[slot] ?? -1];
	if (
		!isBlankCell(offerRaw) &&
		rules.offerValues[slot]?.includes(cellText(offerRaw))
	) {
		return rules.offerLabels[slot] ?? "";
	}
	return hasFallbackCell(cells, rules, slot)
		? (rules.fallbackLabels[slot] ?? "")
		: "";
}

function evalCondCopy(
	cells: readonly SheetCell[],
	rules: CondCopyRulesSoA,
	slot: number,
	requireMatch: boolean,
): MigratedCell | null {
	const guardRaw = cells[rules.guardCol[slot] ?? -1];
	const matched =
		!isBlankCell(guardRaw) &&
		Boolean(rules.guardValues[slot]?.includes(cellText(guardRaw)));
	if (matched !== requireMatch) {
		return null;
	}
	const raw = cells[rules.srcCol[slot] ?? -1];
	if (isBlankCell(raw) || raw === undefined) {
		return null;
	}
	return typeof raw === "boolean" ? String(raw) : raw;
}

function evalCopyCell(
	raw: SheetCell | undefined,
	valueMap: Readonly<Record<string, string>> | undefined,
	isRename: boolean,
	out: MigratedCell[],
	targetIndex: number,
): number {
	if (isBlankCell(raw) || raw === undefined) {
		out[targetIndex] = "";
		return 0;
	}
	if (valueMap) {
		const text = cellText(raw);
		if (Object.hasOwn(valueMap, text)) {
			const mapped = valueMap[text] ?? "";
			out[targetIndex] = mapped;
			return mapped !== text || isRename ? 1 : 0;
		}
	}
	out[targetIndex] = typeof raw === "boolean" ? String(raw) : raw;
	return isRename ? 1 : 0;
}

function runRuleOp(
	program: CompiledMigrationProgram,
	cells: readonly SheetCell[],
	kind: number,
	payload: number,
): MigratedCell | null {
	if (kind === OP_COND_COPY_ONLY || kind === OP_COND_COPY_SKIP) {
		return evalCondCopy(
			cells,
			program.condCopyRules,
			payload,
			kind === OP_COND_COPY_ONLY,
		);
	}
	const label = evalDeriveRule(cells, program.deriveRules, payload);
	return label === "" ? null : label;
}

function runCopyOp(
	program: CompiledMigrationProgram,
	cells: readonly SheetCell[],
	out: MigratedCell[],
	t: number,
	inst: number,
): number {
	const kind = opKindOf(inst);
	const srcIndex = opPayloadOf(inst);
	const map =
		kind === OP_COPY_MAP || kind === OP_RENAME_MAP
			? program.valueMaps[t]
			: undefined;
	const isRename = kind === OP_RENAME || kind === OP_RENAME_MAP;
	return evalCopyCell(cells[srcIndex], map, isRename, out, t);
}

export function runCompiledRow(
	program: CompiledMigrationProgram,
	cells: readonly SheetCell[],
	out: MigratedCell[],
): number {
	const { ops } = program;
	let converted = 0;
	for (let t = 0; t < ops.length; t += 1) {
		const inst = ops[t] ?? OP_EMPTY;
		const kind = opKindOf(inst);
		if (kind === OP_EMPTY) {
			out[t] = "";
		} else if (kind <= OP_RENAME_MAP) {
			converted += runCopyOp(program, cells, out, t, inst);
		} else {
			const result = runRuleOp(program, cells, kind, opPayloadOf(inst));
			out[t] = result ?? "";
			if (result !== null) {
				converted += 1;
			}
		}
	}
	return converted;
}

/** 매핑 규칙이 소비하는 원본 열 이름 목록 */
export function sourceHeadersOf(mapping: SheetColumnMapping): string[] {
	if (
		mapping.kind === "same" ||
		mapping.kind === "rename" ||
		mapping.kind === "conditional_copy"
	) {
		return [mapping.sourceHeader];
	}
	if (mapping.kind === "derive_choice") {
		return [
			...(mapping.offerHeader ? [mapping.offerHeader] : []),
			...mapping.fallbackHeaders,
		];
	}
	return [];
}
