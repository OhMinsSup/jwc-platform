import { isDeepStrictEqual } from "node:util";

import { parseStoredFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { RETREAT_MIGRATION_PRESET } from "@jwc/form-core/samples/retreat-ride";
import { planRetreatDraftUpgrade } from "@jwc/form-core/samples/retreat-upgrade";
import { systemColumnIndex } from "@jwc/form-core/sheet/columns";
import { columnLetter } from "@jwc/google/sheets-client";
import { FakeSheets } from "@jwc/google/testing";
import { createGoogleSheetsStore } from "@jwc/submission-store/google-sheets";

import type { LiveFormSnapshot } from "./migration-snapshot";
import {
	detectUnmatchedHints,
	extractTfTeamLabels,
	findDanglingTemplateKeys,
	summarizeFields,
	summarizeSheetTables,
} from "./migration-verifier-checks";
import type {
	FieldSummary,
	SheetTablesSummary,
} from "./migration-verifier-checks";

/**
 * 운영 스냅샷을 메모리(FakeSheets)에만 복제해 초안 업그레이드 + 시트 마이그레이션을 시뮬레이션한다.
 * 개인정보(이름·연락처·자유입력 원문·계좌번호)는 리포트에 절대 포함하지 않는다.
 */

export interface MigrationVerificationReport {
	draftUpgrade: {
		applicable: boolean;
		danglingTemplateKeys: string[];
		draftMatchesPublished: boolean;
		issues: { message: string; path: string }[];
		summary: string[];
		tfTeamOptionsAfter: string[];
		unmatchedHints: string[];
	};
	form: {
		fields: FieldSummary[];
		sheetName: string;
		slug: string;
		status: string;
	};
	sheetMigration: {
		addedColumns: { header: string; source: string }[];
		aggregatedIssues: { count: number; header: string; message: string }[];
		backupSheetName: string | null;
		convertedCellCount: number;
		needsMigration: boolean;
		paidAfter: Record<string, number>;
		paidBefore: Record<string, number>;
		preservedExtraColumns: string[];
		removedColumns: string[];
		rideModeCounts: Record<string, number>;
		roundTripRowCount: number;
		rowCount: number;
		skippedNonIdRowCount: number;
		sourceHeaders: string[];
		tables: SheetTablesSummary;
		targetHeaders: string[];
		tfTeamSelectedCount: number;
		validationIssueCount: number;
	};
}

function countByValue(values: readonly string[]): Record<string, number> {
	const counts: Record<string, number> = {};
	for (const raw of values) {
		const key = raw === "" ? "(비어 있음)" : raw;
		counts[key] = (counts[key] ?? 0) + 1;
	}
	return counts;
}

function countRawPaid(
	headers: readonly string[],
	rows: readonly (readonly (string | number | boolean)[])[],
): Record<string, number> {
	const idCol = systemColumnIndex(headers, "id");
	const paidCol = systemColumnIndex(headers, "paid");
	if (idCol === -1 || paidCol === -1) {
		return {};
	}
	const paidValues: string[] = [];
	for (const row of rows) {
		if (String(row[idCol] ?? "").trim() !== "") {
			paidValues.push(String(row[paidCol] ?? "").trim());
		}
	}
	return countByValue(paidValues);
}

function aggregateStoredIssues(
	stored: readonly { issues: Record<string, string> }[],
): { count: number; header: string; message: string }[] {
	const map = new Map<
		string,
		{ count: number; header: string; message: string }
	>();
	for (const row of stored) {
		for (const [header, message] of Object.entries(row.issues)) {
			const key = `${header}\0${message}`;
			const entry = map.get(key) ?? { header, message, count: 0 };
			entry.count += 1;
			map.set(key, entry);
		}
	}
	return [...map.values()];
}

async function seedFakeSheets(snapshot: LiveFormSnapshot): Promise<FakeSheets> {
	const sheets = new FakeSheets();
	const { headers, rows, info } = snapshot.sheet;
	if (headers.length === 0) {
		return sheets;
	}
	const sheetId = await sheets.addSheet(snapshot.sheetName);
	const normalizedRows = rows.map((row) =>
		row.map((cell) => (typeof cell === "boolean" ? String(cell) : cell)),
	);
	const allRows = [headers, ...normalizedRows];
	const lastCol = columnLetter(headers.length);
	await sheets.updateValues(
		`'${snapshot.sheetName}'!A1:${lastCol}${allRows.length}`,
		allRows,
	);
	if (info) {
		sheets.meta.set(snapshot.sheetName, { ...info, sheetId });
	}
	return sheets;
}

function countTfSelected(
	rows: readonly { answers: Record<string, unknown> }[],
): number {
	return rows.filter(
		(r) => Array.isArray(r.answers.tf_team) && r.answers.tf_team.length > 0,
	).length;
}

async function simulateSheetMigration(
	snapshot: LiveFormSnapshot,
	targetDefinition: FormDefinition,
	previousDefinition: FormDefinition,
	now: number,
): Promise<MigrationVerificationReport["sheetMigration"]> {
	const sheets = await seedFakeSheets(snapshot);
	const store = createGoogleSheetsStore(sheets);
	const target = {
		collection: snapshot.sheetName,
		definition: targetDefinition,
	};
	const opts = { previousDefinition, preset: RETREAT_MIGRATION_PRESET };
	const preview = await store.previewMigration(target, opts);
	const migrated = await store.migrate(target, { ...opts, now });
	const roundTrip = await store.list(target);
	const migratedGrid = sheets.tabs.get(snapshot.sheetName) ?? [];
	const migratedHeaders = (migratedGrid[0] ?? []).map(String);
	const beforeTables = (snapshot.sheet.info?.tables ?? []).map((t) => t.name);
	const tables = summarizeSheetTables(
		sheets,
		snapshot.sheetName,
		migrated.backupSheetName,
		migratedHeaders,
		beforeTables,
	);
	return {
		sourceHeaders: preview.sourceHeaders,
		targetHeaders: preview.targetHeaders,
		tables,
		needsMigration: preview.needsMigration,
		addedColumns: preview.columnChanges.added,
		removedColumns: preview.columnChanges.removed.map((c) => c.header),
		preservedExtraColumns: preview.columnChanges.preservedExtra,
		rowCount: preview.rowCount,
		skippedNonIdRowCount: preview.skippedNonIdRowCount,
		convertedCellCount: preview.convertedCellCount,
		validationIssueCount: preview.validationIssueCount,
		backupSheetName: migrated.backupSheetName,
		roundTripRowCount: roundTrip.length,
		aggregatedIssues: aggregateStoredIssues(roundTrip),
		paidBefore: countRawPaid(snapshot.sheet.headers, snapshot.sheet.rows),
		paidAfter: countRawPaid(migratedHeaders, migratedGrid.slice(1)),
		rideModeCounts: countByValue(
			roundTrip.map((r) => String(r.answers.ride_mode ?? "")),
		),
		tfTeamSelectedCount: countTfSelected(roundTrip),
	};
}

export async function verifyMigrationSnapshot(
	snapshot: LiveFormSnapshot,
	now = Date.now(),
): Promise<MigrationVerificationReport> {
	const parsedDraft = parseStoredFormDefinition(snapshot.draftDefinition);
	if (!parsedDraft.ok) {
		throw new Error(
			`draftDefinition 파싱 실패: ${parsedDraft.issues.map((i) => i.message).join(", ")}`,
		);
	}
	const parsedPub =
		snapshot.publishedDefinition === null
			? null
			: parseStoredFormDefinition(snapshot.publishedDefinition);
	const previousDefinition =
		parsedPub?.ok === true ? parsedPub.definition : parsedDraft.definition;
	const upgrade = planRetreatDraftUpgrade(parsedDraft.definition);
	const targetDefinition = upgrade.applicable
		? upgrade.definition
		: parsedDraft.definition;
	const sheetMigration = await simulateSheetMigration(
		snapshot,
		targetDefinition,
		previousDefinition,
		now,
	);
	return {
		form: {
			slug: snapshot.slug,
			sheetName: snapshot.sheetName,
			status: snapshot.status,
			fields: summarizeFields(parsedDraft.definition),
		},
		draftUpgrade: {
			applicable: upgrade.applicable,
			draftMatchesPublished:
				parsedPub?.ok === true &&
				isDeepStrictEqual(parsedDraft.definition, parsedPub.definition),
			summary: upgrade.summary,
			issues: upgrade.issues,
			danglingTemplateKeys: findDanglingTemplateKeys(targetDefinition),
			tfTeamOptionsAfter: extractTfTeamLabels(targetDefinition),
			unmatchedHints: detectUnmatchedHints(parsedDraft.definition),
		},
		sheetMigration,
	};
}

function listText(items: readonly string[]): string {
	return items.length > 0 ? items.join(", ") : "없음";
}

function formatSheetSection(
	sheet: MigrationVerificationReport["sheetMigration"],
): string[] {
	return [
		"[2] Google Sheets 마이그레이션 시뮬레이션",
		`  원본 열 (${sheet.sourceHeaders.length}): ${sheet.sourceHeaders.join(", ")}`,
		`  새 열   (${sheet.targetHeaders.length}): ${sheet.targetHeaders.join(", ")}`,
		`  추가·변환 열: ${listText(sheet.addedColumns.map((c) => `${c.header}(${c.source})`))}`,
		`  제거(백업 보관) 열: ${listText(sheet.removedColumns)}`,
		`  운영자 유지 열: ${listText(sheet.preservedExtraColumns)}`,
		`  응답 행: ${sheet.rowCount}건 (ID 없는 행 제외: ${sheet.skippedNonIdRowCount}건, 재파싱: ${sheet.roundTripRowCount}건)`,
		`  자동 변환 셀: ${sheet.convertedCellCount}개 · 검증 오류: ${sheet.validationIssueCount}건`,
		`  납입 분포 (전 → 후): ${JSON.stringify(sheet.paidBefore)} → ${JSON.stringify(sheet.paidAfter)}`,
		`  차량/픽업 분포: ${JSON.stringify(sheet.rideModeCounts)}`,
		`  섬김 영역 선택 인원: ${sheet.tfTeamSelectedCount}명`,
		`  시트 표(Table): 전=[${listText(sheet.tables.before)}] → 운영=[${listText(sheet.tables.afterActive.map((t) => t.name))}] · 백업=[${listText(sheet.tables.afterBackup)}]`,
		...sheet.aggregatedIssues.map(
			(issue) =>
				`  [파싱 경고] ${issue.header}: ${issue.message} (${issue.count}건)`,
		),
	];
}

export function formatVerificationReport(
	report: MigrationVerificationReport,
): string {
	const { draftUpgrade: draft } = report;
	const lines: string[] = [
		`=== 마이그레이션 시뮬레이션 리포트 (메모리 검증 · 운영 쓰기 0건) ===`,
		`폼: ${report.form.slug} (상태: ${report.form.status}, 시트 탭: ${report.form.sheetName})`,
		`현재 질문 수: ${report.form.fields.length}개`,
		"",
		"[1] 초안(draftDefinition) 업그레이드 점검",
		`  적용 대상: ${draft.applicable ? "예" : "아니오 (이미 최신 구조)"} · 초안=게시본: ${draft.draftMatchesPublished ? "일치" : "다름/미게시"}`,
		`  섬김 영역 선택지(업그레이드 후): ${listText(draft.tfTeamOptionsAfter)}`,
		`  알림 템플릿 누락 변수: ${listText(draft.danglingTemplateKeys)}`,
		...draft.summary.map((item) => `  - ${item}`),
		...draft.issues.map((issue) => `  [오류] ${issue.path}: ${issue.message}`),
		...draft.unmatchedHints.map((hint) => `  [확인 필요] ${hint}`),
		"",
		...formatSheetSection(report.sheetMigration),
	];
	return lines.join("\n");
}
