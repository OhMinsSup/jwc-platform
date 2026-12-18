import { parseStoredFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import {
	columnHeaderOf,
	isDisplayOnly,
} from "@jwc/form-core/definition/fields";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { systemColumnIndex } from "@jwc/form-core/sheet/columns";
import type { ReadCell } from "@jwc/google/cell-data";
import type { SheetInfo } from "@jwc/google/sheet-info";
import { z } from "zod";

/**
 * 폼·시트 스냅샷 스키마와 개인정보 익명화 변환기 (순수 함수).
 * 헤더별 익명화 규칙을 Uint8Array 열 종류 표로 한 번 컴파일한 뒤 행을 순회한다.
 */

const ReadCellSchema = z.union([z.string(), z.number(), z.boolean()]);

export const LiveFormSnapshotSchema = z.object({
	slug: z.string().min(1),
	sheetName: z.string().min(1),
	spreadsheetId: z.string().nullable().default(null),
	status: z.enum(["draft", "open", "closed"]),
	draftDefinition: z.unknown(),
	publishedDefinition: z.unknown().nullable().default(null),
	sheet: z.object({
		headers: z.array(z.string()),
		rows: z.array(z.array(ReadCellSchema)),
		info: z.custom<SheetInfo>().optional(),
		tableNames: z.array(z.string()).default([]),
	}),
});

export type LiveFormSnapshot = z.infer<typeof LiveFormSnapshotSchema>;

const SAFE_ACCOUNT = "테스트은행 0000-00-0000000 홍길동";

const KIND_TEXT = 0;
const KIND_ID = 1;
const KIND_KEEP = 2;
const KIND_PHONE = 3;
const KIND_EMAIL = 4;
const KIND_NAME = 5;
const KIND_INVITER = 6;

const PaymentObjectSchema = z.looseObject({
	payment: z.looseObject({ account: z.unknown() }).optional(),
});

function maskDefinitionAccount(raw: unknown): unknown {
	const parsed = PaymentObjectSchema.safeParse(raw);
	if (!parsed.success || !parsed.data.payment) {
		return raw;
	}
	return {
		...parsed.data,
		payment: { ...parsed.data.payment, account: SAFE_ACCOUNT },
	};
}

function fieldByHeaderMap(
	definition: FormDefinition | undefined,
): Map<string, FieldDef> {
	const map = new Map<string, FieldDef>();
	for (const field of definition?.fields ?? []) {
		if (!isDisplayOnly(field)) {
			map.set(columnHeaderOf(field), field);
		}
	}
	return map;
}

const HEADER_KIND_TABLE: Readonly<Record<string, number>> = {
	연락처: KIND_PHONE,
	이름: KIND_NAME,
	초대자: KIND_INVITER,
};

const FIELD_TYPE_KIND: Partial<Record<FieldDef["type"], number>> = {
	single_choice: KIND_KEEP,
	multi_choice: KIND_KEEP,
	boolean: KIND_KEEP,
	date: KIND_KEEP,
	time: KIND_KEEP,
	datetime: KIND_KEEP,
	number: KIND_KEEP,
	rating: KIND_KEEP,
	phone: KIND_PHONE,
	email: KIND_EMAIL,
};

function classifyColumn(
	header: string,
	colIndex: number,
	systemCols: { idCol: number; paidCol: number; submittedCol: number },
	field: FieldDef | undefined,
): number {
	if (colIndex === systemCols.idCol) {
		return KIND_ID;
	}
	if (colIndex === systemCols.submittedCol || colIndex === systemCols.paidCol) {
		return KIND_KEEP;
	}
	return (
		(field ? FIELD_TYPE_KIND[field.type] : undefined) ??
		HEADER_KIND_TABLE[header] ??
		KIND_TEXT
	);
}

function compileColumnKinds(
	headers: readonly string[],
	definition: FormDefinition | undefined,
): Uint8Array {
	const byHeader = fieldByHeaderMap(definition);
	const systemCols = {
		idCol: systemColumnIndex(headers, "id"),
		submittedCol: systemColumnIndex(headers, "submittedAt"),
		paidCol: systemColumnIndex(headers, "paid"),
	};
	const kinds = new Uint8Array(headers.length);
	for (let col = 0; col < headers.length; col += 1) {
		const trimmed = (headers[col] ?? "").trim();
		kinds[col] = classifyColumn(
			trimmed,
			col,
			systemCols,
			byHeader.get(trimmed),
		);
	}
	return kinds;
}

const STRING_FORMATTERS: readonly ((text: string, rowNum: number) => string)[] =
	[
		(text, n) => `샘플${n} (${text.trim().length}자)`,
		(_, n) => `anon_${String(n).padStart(4, "0")}`,
		(text) => text,
		(_, n) => `010-0000-${String(n).padStart(4, "0")}`,
		(_, n) => `user${n}@example.test`,
		(_, n) => `신청자${n}`,
		(_, n) => `초대자${n}`,
	];

function anonymizeCellByKind(
	kind: number,
	cell: ReadCell | undefined,
	rowNum: number,
): ReadCell {
	if (cell === undefined || (typeof cell === "string" && cell.trim() === "")) {
		return "";
	}
	if (kind === KIND_ID) {
		return `anon_${String(rowNum).padStart(4, "0")}`;
	}
	if (kind === KIND_KEEP || typeof cell !== "string") {
		return cell;
	}
	const format = STRING_FORMATTERS[kind] ?? STRING_FORMATTERS[KIND_TEXT];
	return format ? format(cell, rowNum) : "";
}

export function anonymizeSnapshot(
	snapshot: LiveFormSnapshot,
): LiveFormSnapshot {
	const parsed = parseStoredFormDefinition(
		snapshot.publishedDefinition ?? snapshot.draftDefinition,
	);
	const { headers, rows } = snapshot.sheet;
	const colKinds = compileColumnKinds(
		headers,
		parsed.ok ? parsed.definition : undefined,
	);
	const colCount = headers.length;
	const safeRows = rows.map((row, rowIndex) => {
		const rowNum = rowIndex + 1;
		const out = Array.from<ReadCell>({ length: colCount });
		for (let col = 0; col < colCount; col += 1) {
			out[col] = anonymizeCellByKind(
				colKinds[col] ?? KIND_TEXT,
				row[col],
				rowNum,
			);
		}
		return out;
	});

	return {
		...snapshot,
		spreadsheetId: null,
		draftDefinition: maskDefinitionAccount(snapshot.draftDefinition),
		publishedDefinition:
			snapshot.publishedDefinition === null
				? null
				: maskDefinitionAccount(snapshot.publishedDefinition),
		sheet: { ...snapshot.sheet, rows: safeRows },
	};
}
