import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { RETREAT_MIGRATION_PRESET } from "@jwc/form-core/samples/retreat-ride";
import { headerRow } from "@jwc/form-core/sheet/columns";
import { FakeSheets } from "@jwc/google/testing";
import { describe, expect, it } from "vite-plus/test";

import { createGoogleSheetsStore } from "../src/google-sheets/store";
import { createMemorySubmissionStore } from "../src/memory";
import {
	bindSheetMigrator,
	isSheetMigratableStore,
} from "../src/migration-port";

const TAB = "신청자목록";
const NOW = Date.UTC(2026, 11, 18, 13, 30, 0);
const FRI_SERIAL = 46_402;
const TIME_1900 = 19 / 24;

function targetDefinition(): FormDefinition {
	const parsed = parseFormDefinition(retreat2026Definition);
	if (!parsed.ok) {
		throw new Error("fixture invalid");
	}
	return parsed.definition;
}

const LEGACY_HEADERS = [
	"ID",
	"신청일시",
	"VIP",
	"초대자",
	"이름",
	"연락처",
	"성별",
	"소속",
	"또래",
	"숙박형태",
	"참석일자",
	"참석시간",
	"픽업메모",
	"TF팀",
	"차량지원",
	"차량정보",
	"납입여부",
	"비고",
];

async function seedLegacySheet() {
	const sheets = new FakeSheets();
	await sheets.addSheet(TAB);
	await sheets.updateValues(`'${TAB}'!A1:R3`, [
		LEGACY_HEADERS,
		[
			"s1",
			"2026년 12월 01일 (화) 10:00",
			"아니요",
			"",
			"김운전",
			"010-1111-2222",
			"남성",
			"청년1부",
			"95또래",
			"3박4일",
			"",
			"",
			"",
			"없음",
			"가능",
			"금 19시 교회 출발 3명",
			"납입",
			"VIP팀",
		],
		[
			"s2",
			"2026년 12월 01일 (화) 11:00",
			"아니요",
			"",
			"박픽업",
			"010-3333-4444",
			"여성",
			"청년2부",
			"98또래",
			"1박2일",
			FRI_SERIAL,
			TIME_1900,
			"경기광주역",
			"찬양팀",
			"불가",
			"",
			"미납",
			"창가",
		],
	]);
	return sheets;
}

describe("Google Sheets 응답 시트 마이그레이션", () => {
	it("미리보기는 원본 시트를 건드리지 않고 열 변경·응답 수·오류 0건을 계산한다", async () => {
		const sheets = await seedLegacySheet();
		const store = createGoogleSheetsStore(sheets);
		const target = { collection: TAB, definition: targetDefinition() };

		const preview = await store.previewMigration(target, {
			preset: RETREAT_MIGRATION_PRESET,
		});
		expect(preview).toMatchObject({
			needsMigration: true,
			rowCount: 2,
			validationIssueCount: 0,
		});
		expect(preview.targetHeaders).toStrictEqual([
			...headerRow(target.definition),
			"비고",
		]);
		expect(sheets.tabs.size).toBe(1);
	});

	it("원본 탭을 백업 이름으로 옮기고 새 열 구조·변환 데이터·표를 원래 탭 이름으로 교체한다", async () => {
		const sheets = await seedLegacySheet();
		const store = createGoogleSheetsStore(sheets);
		const target = { collection: TAB, definition: targetDefinition() };

		const result = await store.migrate(target, {
			now: NOW,
			preset: RETREAT_MIGRATION_PRESET,
		});
		expect(result).toMatchObject({
			backupSheetName: "신청자목록_backup_20261218_2230",
			migratedRowCount: 2,
			validationIssueCount: 0,
		});
		expect(
			sheets.tabs.get("신청자목록_backup_20261218_2230")?.[0],
		).toStrictEqual(LEGACY_HEADERS);
		const all = await store.list(target);
		expect(all.map((row) => row.id)).toStrictEqual(["s1", "s2"]);
		expect(all[0]).toMatchObject({
			paid: true,
			answers: {
				ride_mode: "offer",
				ride_details: "금 19시 교회 출발 3명",
			},
		});
		expect(all[1]?.answers).toMatchObject({
			ride_mode: "pickup",
			pickup_date: "2027-01-15",
			pickup_time: "19:00",
			tf_team: ["praise"],
		});
	});

	it("같은 시각에 마이그레이션을 두 번 실행해도 백업 탭 이름이 겹치지 않는다", async () => {
		const sheets = new FakeSheets();
		await sheets.addSheet(TAB);
		await sheets.updateValues(`'${TAB}'!A1:R1`, [LEGACY_HEADERS]);
		const store = createGoogleSheetsStore(sheets);
		const target = { collection: TAB, definition: targetDefinition() };

		const first = await store.migrate(target, {
			now: NOW,
			preset: RETREAT_MIGRATION_PRESET,
		});
		const second = await store.migrate(target, {
			now: NOW,
			preset: RETREAT_MIGRATION_PRESET,
		});
		expect(first.backupSheetName).toBe("신청자목록_backup_20261218_2230");
		expect(second.backupSheetName).toBe("신청자목록_backup_20261218_2230_2");
	});
});

describe("SheetMigratableStore Seam 분리", () => {
	it("GoogleSheetsStore만 시트 마이그레이션 Seam을 제공하고 MemorySubmissionStore는 저장소 독립 포트만 구현한다", async () => {
		const sheets = await seedLegacySheet();
		const sheetStore = createGoogleSheetsStore(sheets);
		const memStore = createMemorySubmissionStore();

		expect(isSheetMigratableStore(sheetStore)).toBe(true);
		expect(isSheetMigratableStore(memStore)).toBe(false);

		const migrator = bindSheetMigrator(sheetStore, {
			collection: TAB,
			definition: targetDefinition(),
		});
		const preview = await migrator.previewMigration({
			preset: RETREAT_MIGRATION_PRESET,
		});
		expect(preview.rowCount).toBe(2);
	});
});
