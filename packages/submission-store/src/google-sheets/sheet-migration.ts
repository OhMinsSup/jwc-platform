import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { planSheetMigration } from "@jwc/form-core/sheet/migration";
import type { SheetMigrationPreview } from "@jwc/form-core/sheet/migration";
import { createZoneClock } from "@jwc/form-core/time";
import { columnLetter } from "@jwc/google/sheets-client";
import type { SheetsClient } from "@jwc/google/sheets-client";
import {
	MAX_SHEET_TITLE_LENGTH,
	sameSheetTitle,
} from "@jwc/google/spreadsheet-ref";

import type {
	StoreMigrationOptions,
	StoreMigrationResult,
} from "../migration-port";
import { planSheetLayout } from "./layout-plan";
import { layoutRequests } from "./layout-requests";
import { a1, ensureSheetLayout } from "./sheet-layout";

/**
 * Google Sheets 응답 탭 마이그레이션 (미리보기 + 백업·원자 교체).
 * - 기존 탭을 먼저 건드리지 않고 새 스테이징 탭에 헤더·변환 행·표·서식을 완전히 만든 뒤,
 *   단일 batchUpdate로 기존 탭을 백업 이름으로 바꾸고 스테이징 탭을 원래 탭 이름으로 교체한다.
 * - 중간에 실패해도 운영 탭의 원본 데이터는 100% 그대로 남는다.
 */

const ALL_COLUMNS = "A:ZZ";

function timestampSuffix(now: number, timeZone: string): string {
	const local = createZoneClock(timeZone).dateTime(now);
	// "2026-06-01T20:45" → "20260601_2045"
	return `${local.slice(0, 4)}${local.slice(5, 7)}${local.slice(8, 10)}_${local.slice(11, 13)}${local.slice(14, 16)}`;
}

function uniqueTabTitle(
	baseName: string,
	suffix: string,
	existingTitles: readonly string[],
): string {
	const hasConflict = (candidate: string) =>
		existingTitles.some((title) => sameSheetTitle(title, candidate));
	for (let attempt = 1; ; attempt += 1) {
		const tail = attempt === 1 ? suffix : `${suffix}_${attempt}`;
		const maxBase = Math.max(1, MAX_SHEET_TITLE_LENGTH - tail.length);
		const candidate = `${baseName.slice(0, maxBase)}${tail}`;
		if (!hasConflict(candidate)) {
			return candidate;
		}
	}
}

async function readSheetState(client: SheetsClient, sheetName: string) {
	const tabs = await client.listSheets();
	const info = tabs.find((sheet) => sameSheetTitle(sheet.title, sheetName));
	if (!info) {
		return { tabs, info: undefined, headers: [] as string[], dataRows: [] };
	}
	const rows = await client.getValues(a1(info.title, ALL_COLUMNS));
	const [headerRow = [], ...dataRows] = rows;
	const headers = headerRow.map((cell) => String(cell).trim());
	return { tabs, info, headers, dataRows };
}

function toPreview(
	plan: ReturnType<typeof planSheetMigration>,
): SheetMigrationPreview {
	const { migratedRows: _omit, ...preview } = plan;
	return preview;
}

export async function previewGoogleSheetMigration(
	client: SheetsClient,
	sheetName: string,
	definition: FormDefinition,
	options: StoreMigrationOptions = {},
): Promise<SheetMigrationPreview> {
	const state = await readSheetState(client, sheetName);
	const plan = planSheetMigration({
		targetDefinition: definition,
		previousDefinition: options.previousDefinition,
		sourceHeaders: state.headers,
		sourceRows: state.dataRows,
		preserveExtraHeaders: options.preserveExtraHeaders,
		preset: options.preset,
		includeRows: false,
	});
	return toPreview(plan);
}

interface SwapStagingInput {
	backupSheetName: string;
	definition: FormDefinition;
	oldIndex: number;
	oldSheetId: number;
	plan: ReturnType<typeof planSheetMigration>;
	sheetName: string;
	stagingName: string;
	tableNames: ReadonlySet<string>;
}

function swapTabRequests(
	oldSheetId: number,
	stagingSheetId: number,
	backupSheetName: string,
	sheetName: string,
	oldIndex: number,
): unknown[] {
	return [
		{
			updateSheetProperties: {
				properties: { sheetId: oldSheetId, title: backupSheetName },
				fields: "title",
			},
		},
		{
			updateSheetProperties: {
				properties: {
					sheetId: stagingSheetId,
					title: sheetName,
					index: oldIndex,
				},
				fields: "title,index",
			},
		},
	];
}

async function writeAndSwapStagingTab(
	client: SheetsClient,
	input: SwapStagingInput,
): Promise<void> {
	const stagingSheetId = await client.addSheet(input.stagingName);
	const allRows = [input.plan.targetHeaders, ...input.plan.migratedRows];
	const lastCol = columnLetter(input.plan.targetHeaders.length);
	await client.updateValues(
		a1(input.stagingName, `A1:${lastCol}${allRows.length}`),
		allRows,
	);
	const layoutPlan = planSheetLayout(input.definition, input.sheetName, {
		info: undefined,
		headers: input.plan.targetHeaders,
		isNewTab: true,
		rowCount: allRows.length,
		sampleRows: input.plan.migratedRows,
		tableNames: input.tableNames,
	});
	await client.batchUpdate(layoutRequests(stagingSheetId, layoutPlan));
	await client.batchUpdate(
		swapTabRequests(
			input.oldSheetId,
			stagingSheetId,
			input.backupSheetName,
			input.sheetName,
			input.oldIndex,
		),
	);
}

function migrationTabNames(
	sheetName: string,
	existingTitles: readonly string[],
	now: number,
	timeZone: string,
) {
	const stamp = timestampSuffix(now, timeZone);
	const backupSheetName = uniqueTabTitle(
		sheetName,
		`_backup_${stamp}`,
		existingTitles,
	);
	const stagingName = uniqueTabTitle(sheetName, `_mig_${stamp}`, [
		...existingTitles,
		backupSheetName,
	]);
	return { backupSheetName, stagingName };
}

async function createMissingTabResult(
	client: SheetsClient,
	sheetName: string,
	definition: FormDefinition,
): Promise<StoreMigrationResult> {
	const targetHeaders = await ensureSheetLayout(client, sheetName, definition);
	return {
		backupSheetName: null,
		migratedRowCount: 0,
		convertedCellCount: 0,
		targetHeaders,
		validationIssueCount: 0,
	};
}

export async function applyGoogleSheetMigration(
	client: SheetsClient,
	sheetName: string,
	definition: FormDefinition,
	options: StoreMigrationOptions = {},
): Promise<StoreMigrationResult> {
	const state = await readSheetState(client, sheetName);
	if (!state.info) {
		return await createMissingTabResult(client, sheetName, definition);
	}
	const plan = planSheetMigration({
		targetDefinition: definition,
		previousDefinition: options.previousDefinition,
		sourceHeaders: state.headers,
		sourceRows: state.dataRows,
		preserveExtraHeaders: options.preserveExtraHeaders,
		preset: options.preset,
	});
	const { backupSheetName, stagingName } = migrationTabNames(
		sheetName,
		state.tabs.map((sheet) => sheet.title),
		options.now ?? Date.now(),
		definition.timezone,
	);
	const tableNames = new Set(
		state.tabs.flatMap((sheet) => sheet.tables.map((table) => table.name)),
	);
	await writeAndSwapStagingTab(client, {
		backupSheetName,
		definition,
		oldIndex: state.info.index ?? 0,
		oldSheetId: state.info.sheetId,
		plan,
		sheetName,
		stagingName,
		tableNames,
	});
	return {
		backupSheetName,
		migratedRowCount: plan.rowCount,
		convertedCellCount: plan.convertedCellCount,
		targetHeaders: plan.targetHeaders,
		validationIssueCount: plan.validationIssueCount,
	};
}
