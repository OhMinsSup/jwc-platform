import type { FormDefinition } from "../definition/definition";
import type { FieldDef } from "../definition/fields";
import type { SheetCell } from "./cells";
import { headerRow, sheetPlan, systemColumnIndex } from "./columns";
import type { SheetColumn, SheetPlan } from "./columns";
import { compileMigrationProgram } from "./migration-compile";
import { runCompiledRow } from "./migration-rules";
import type { MigratedCell, SheetColumnMapping } from "./migration-rules";
import {
	buildExtraColumns,
	EMPTY_MIGRATION_PRESET,
	fieldMap,
	resolveMappings,
} from "./migration-suggest";
import type {
	ExtraColumnInfo,
	SheetMigrationPreset,
} from "./migration-suggest";
import { createSheetRowParser } from "./rows";

/**
 * 응답 시트 스키마·데이터 마이그레이션 계획기 (순수 함수).
 * 현재 시트 헤더·행과 대상 폼 정의로 열 변경 요약, 변환 행, 검증 경고를 계산한다.
 */

export interface ColumnChangeSummary {
	added: { header: string; source: string }[];
	kept: { header: string; note?: string }[];
	preservedExtra: string[];
	removed: { header: string; origin: "removed_field" | "custom" }[];
}

export interface ValidationSample {
	id: string;
	issues: Record<string, string>;
}

export interface SheetMigrationPreview {
	columnChanges: ColumnChangeSummary;
	convertedCellCount: number;
	extraColumns: ExtraColumnInfo[];
	needsMigration: boolean;
	previewRows: string[][];
	rowCount: number;
	skippedNonIdRowCount: number;
	sourceHeaders: string[];
	targetHeaders: string[];
	validationIssueCount: number;
	validationSamples: ValidationSample[];
}

export interface SheetMigrationPlan extends SheetMigrationPreview {
	migratedRows: MigratedCell[][];
}

export interface SheetMigrationInput {
	/** false이면 변환 행 전체 배열을 보관하지 않고 미리보기·통계만 계산한다 */
	includeRows?: boolean;
	/** 새 탭에 남길 추가/삭제 열. 생략 시 운영자 추가 열은 유지하고 삭제된 질문 열은 제외 */
	preserveExtraHeaders?: readonly string[];
	/** 도메인별 호환 열 매핑 프리셋 (생략 시 범용 규칙만 적용) */
	preset?: SheetMigrationPreset;
	previousDefinition?: FormDefinition;
	sourceHeaders: readonly string[];
	sourceRows: readonly (readonly SheetCell[])[];
	targetDefinition: FormDefinition;
}

const MAX_PREVIEW_ROWS = 5;
const MAX_VALIDATION_SAMPLES = 5;

function columnNote(
	column: SheetColumn,
	previousFields: ReadonlyMap<string, FieldDef>,
	mapping: SheetColumnMapping,
): string | undefined {
	if (column.kind === "system") {
		return undefined;
	}
	const previous = previousFields.get(column.field.id);
	if (previous && previous.type !== column.field.type) {
		return "유형 변경 (열 서식·검증 갱신)";
	}
	return mapping.kind === "same" ? mapping.description : undefined;
}

function summarizeColumns(
	created: readonly SheetColumn[],
	mappings: ReadonlyMap<string, SheetColumnMapping>,
	previousFields: ReadonlyMap<string, FieldDef>,
	extraColumns: readonly ExtraColumnInfo[],
	preservedSet: ReadonlySet<string>,
): ColumnChangeSummary {
	const kept: ColumnChangeSummary["kept"] = [];
	const added: ColumnChangeSummary["added"] = [];
	for (const column of created) {
		const mapping = mappings.get(column.header);
		if (!mapping) {
			continue;
		}
		if (mapping.kind === "same") {
			kept.push({
				header: column.header,
				note: columnNote(column, previousFields, mapping),
			});
		} else {
			added.push({ header: column.header, source: mapping.description ?? "" });
		}
	}
	return {
		kept,
		added,
		preservedExtra: extraColumns
			.filter((extra) => preservedSet.has(extra.header))
			.map((extra) => extra.header),
		removed: extraColumns
			.filter((extra) => !preservedSet.has(extra.header))
			.map((extra) => ({ header: extra.header, origin: extra.origin })),
	};
}

function hasAnyContent(cells: readonly SheetCell[]): boolean {
	for (const cell of cells) {
		if (typeof cell !== "string" || cell.trim() !== "") {
			return true;
		}
	}
	return false;
}

interface RowAccumulator {
	convertedCellCount: number;
	migratedRows: MigratedCell[][];
	previewRows: string[][];
	rowCount: number;
	skippedNonIdRowCount: number;
	validationIssueCount: number;
	validationSamples: ValidationSample[];
}

function recordRowValidation(
	acc: RowAccumulator,
	idText: string,
	errors: Record<string, string>,
): void {
	if (Object.keys(errors).length === 0) {
		return;
	}
	acc.validationIssueCount += 1;
	if (acc.validationSamples.length < MAX_VALIDATION_SAMPLES) {
		acc.validationSamples.push({ id: idText, issues: errors });
	}
}

function createRowAccumulator(): RowAccumulator {
	return {
		migratedRows: [],
		previewRows: [],
		rowCount: 0,
		convertedCellCount: 0,
		skippedNonIdRowCount: 0,
		validationIssueCount: 0,
		validationSamples: [],
	};
}

function migrateRows(
	plan: SheetPlan,
	sourceHeaders: readonly string[],
	sourceRows: readonly (readonly SheetCell[])[],
	layout: {
		includeRows: boolean;
		mappings: ReadonlyMap<string, SheetColumnMapping>;
		targetHeaders: readonly string[];
	},
): RowAccumulator {
	const program = compileMigrationProgram(
		sourceHeaders,
		layout.targetHeaders,
		layout.mappings,
	);
	const colCount = layout.targetHeaders.length;
	const idCol = systemColumnIndex(sourceHeaders, "id");
	const parseRow = createSheetRowParser(plan, layout.targetHeaders);
	const scratch = layout.includeRows
		? null
		: Array.from<MigratedCell>({ length: colCount });
	const acc = createRowAccumulator();

	for (const cells of sourceRows) {
		if (!hasAnyContent(cells)) {
			continue;
		}
		const idText = idCol === -1 ? "" : String(cells[idCol] ?? "").trim();
		if (idText === "") {
			acc.skippedNonIdRowCount += 1;
			continue;
		}
		const row = scratch ?? Array.from<MigratedCell>({ length: colCount });
		acc.convertedCellCount += runCompiledRow(program, cells, row);
		acc.rowCount += 1;
		if (layout.includeRows) {
			acc.migratedRows.push(row);
		}
		if (acc.previewRows.length < MAX_PREVIEW_ROWS) {
			acc.previewRows.push(row.map(String));
		}
		recordRowValidation(acc, idText, parseRow(row).errors);
	}
	return acc;
}

function hasHeaderChange(
	sourceHeaders: readonly string[],
	targetHeaders: readonly string[],
): boolean {
	if (sourceHeaders.length !== targetHeaders.length) {
		return true;
	}
	for (let i = 0; i < sourceHeaders.length; i += 1) {
		if (sourceHeaders[i] !== targetHeaders[i]) {
			return true;
		}
	}
	return false;
}

function hasFieldTypeChange(
	created: readonly SheetColumn[],
	previousFields: ReadonlyMap<string, FieldDef>,
): boolean {
	return created.some((column) => {
		if (column.kind !== "field") {
			return false;
		}
		const previous = previousFields.get(column.field.id);
		return previous !== undefined && previous.type !== column.field.type;
	});
}

function planTargetLayout(input: SheetMigrationInput, plan: SheetPlan) {
	const preset = input.preset ?? EMPTY_MIGRATION_PRESET;
	const sourceHeaders = input.sourceHeaders.map((header) => header.trim());
	const previousFields = fieldMap(input.previousDefinition);
	const previousHeaders = new Set(
		input.previousDefinition ? headerRow(input.previousDefinition) : [],
	);
	const created = plan.columns.filter(
		(column) => column.kind === "system" || !column.legacyOnly,
	);
	const { mappings, consumedBy } = resolveMappings(
		created,
		new Set(sourceHeaders.filter(Boolean)),
		previousFields,
		preset,
	);
	const baseHeaders = created.map((column) => column.header);
	const extraColumns = buildExtraColumns(
		sourceHeaders,
		new Set(baseHeaders),
		consumedBy,
		previousHeaders,
		preset.retiredHeaders,
	);
	const preservedSet = new Set(
		input.preserveExtraHeaders ??
			extraColumns.filter((e) => e.preserveByDefault).map((e) => e.header),
	);
	const targetHeaders = [
		...baseHeaders,
		...extraColumns
			.filter((extra) => preservedSet.has(extra.header))
			.map((extra) => extra.header),
	];
	const columnChanges = summarizeColumns(
		created,
		mappings,
		previousFields,
		extraColumns,
		preservedSet,
	);
	return {
		sourceHeaders,
		targetHeaders,
		mappings,
		extraColumns,
		columnChanges,
		hasTypeChange: hasFieldTypeChange(created, previousFields),
	};
}

export function planSheetMigration(
	input: SheetMigrationInput,
): SheetMigrationPlan {
	const plan = sheetPlan(input.targetDefinition);
	const layout = planTargetLayout(input, plan);
	const rows = migrateRows(plan, layout.sourceHeaders, input.sourceRows, {
		targetHeaders: layout.targetHeaders,
		mappings: layout.mappings,
		includeRows: input.includeRows ?? true,
	});
	return {
		sourceHeaders: layout.sourceHeaders,
		targetHeaders: layout.targetHeaders,
		columnChanges: layout.columnChanges,
		extraColumns: layout.extraColumns,
		rowCount: rows.rowCount,
		skippedNonIdRowCount: rows.skippedNonIdRowCount,
		convertedCellCount: rows.convertedCellCount,
		validationIssueCount: rows.validationIssueCount,
		validationSamples: rows.validationSamples,
		previewRows: rows.previewRows,
		migratedRows: rows.migratedRows,
		needsMigration:
			hasHeaderChange(layout.sourceHeaders, layout.targetHeaders) ||
			rows.convertedCellCount > 0 ||
			layout.hasTypeChange,
	};
}
