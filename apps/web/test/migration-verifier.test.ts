import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { RETREAT_RIDE_FIELD_IDS } from "@jwc/form-core/samples/retreat-ride";
import { describe, expect, it } from "vite-plus/test";

import { anonymizeSnapshot } from "../scripts/migration-snapshot";
import type { LiveFormSnapshot } from "../scripts/migration-snapshot";
import {
	formatVerificationReport,
	verifyMigrationSnapshot,
} from "../scripts/migration-verifier";

const NOW = Date.UTC(2026, 11, 18, 13, 30, 0);
const FRI_SERIAL = 46_402;
const TIME_1900 = 19 / 24;

function legacyRetreatDefinition() {
	const parsed = parseFormDefinition(retreat2026Definition);
	if (!parsed.ok) {
		throw new Error("fixture invalid");
	}
	const base = parsed.definition;
	return {
		...base,
		payment: {
			account: "신한은행 110-999-888777 실제계좌주",
			amount: {
				kind: "byOption" as const,
				fieldId: "stay_type",
				amounts: { full: 65_000, n2d3: 55_000, n1d2: 45_000, day: 35_000 },
			},
			exemption: base.payment?.exemption,
		},
		fields: [
			...base.fields.filter(
				(field) =>
					!RETREAT_RIDE_FIELD_IDS.includes(field.id) && field.id !== "tf_team",
			),
			{
				id: "department" as const,
				type: "single_choice" as const,
				label: "소속",
				required: true,
				display: "chips" as const,
				options: [
					{ value: "youth1", label: "청년1부" },
					{ value: "youth2", label: "청년2부" },
				],
			},
			{
				id: "arrival_at" as const,
				type: "datetime" as const,
				label: "참석(픽업) 희망 일시",
				columnHeader: "참석일시",
				required: true,
				stepMinutes: 30,
				showIf: {
					op: "notEquals" as const,
					fieldId: "stay_type",
					value: "full",
				},
			},
			{
				id: "arrival_note" as const,
				type: "long_text" as const,
				label: "추가 안내 사항",
				columnHeader: "픽업메모",
				required: false,
				maxLength: 500,
				showIf: {
					op: "notEquals" as const,
					fieldId: "stay_type",
					value: "full",
				},
			},
			{
				id: "tf_team" as const,
				type: "single_choice" as const,
				label: "섬김 지원",
				columnHeader: "TF팀",
				required: false,
				display: "chips" as const,
				options: [
					{ value: "none", label: "없음" },
					{ value: "praise", label: "찬양팀" },
				],
			},
			{
				id: "can_ride" as const,
				type: "boolean" as const,
				label: "차량 지원 가능 여부",
				columnHeader: "차량지원",
				required: false,
				trueLabel: "가능",
				falseLabel: "불가",
			},
			{
				id: "ride_details" as const,
				type: "long_text" as const,
				label: "차량 지원 상세",
				columnHeader: "차량정보",
				required: false,
				maxLength: 500,
				showIf: { op: "equals" as const, fieldId: "can_ride", value: true },
			},
		],
		pages: [
			{
				id: "personal",
				title: "기본 정보",
				fieldIds: [
					"is_vip",
					"vip_welcome",
					"inviter",
					"name",
					"phone",
					"gender",
					"department",
					"age_group",
				],
			},
			{
				id: "attendance",
				title: "참석 정보",
				fieldIds: ["stay_type", "arrival_at", "arrival_note"],
			},
			{
				id: "support",
				title: "봉사 및 지원",
				fieldIds: ["tf_team", "can_ride", "ride_details"],
			},
		],
	};
}

function sampleLiveSnapshot(): LiveFormSnapshot {
	const legacy = legacyRetreatDefinition();
	return {
		slug: "retreat-2027",
		sheetName: "수련회신청",
		spreadsheetId: "prod-spreadsheet-id-secret",
		status: "open",
		draftDefinition: { ...retreat2026Definition, payment: legacy.payment },
		publishedDefinition: legacy,
		sheet: {
			headers: [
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
				"방배정",
			],
			rows: [
				[
					"real-sub-1",
					"2026년 12월 01일 (화) 10:00",
					"아니요",
					"",
					"김실명",
					"010-9876-5432",
					"남성",
					"청년1부",
					"95또래",
					"3박4일",
					"",
					"",
					"",
					"없음",
					"가능",
					"우리집 앞 19시 3명 가능",
					"납입",
					"301호",
				],
				[
					"real-sub-2",
					"2026년 12월 01일 (화) 11:00",
					"네, 초대받았어요",
					"이친구실명",
					"박민감",
					"010-5555-6666",
					"여성",
					"청년2부",
					"98또래",
					"1박2일",
					FRI_SERIAL,
					TIME_1900,
					"경기광주역 1번 출구",
					"찬양팀",
					"불가",
					"",
					"면제",
					"202호",
				],
			],
			tableNames: [],
		},
	};
}

describe(anonymizeSnapshot, () => {
	it("계좌번호·스프레드시트 ID·실명·전화번호·자유입력 원문을 모두 제거하고 구조·날짜·납입은 유지한다", () => {
		const anonymized = anonymizeSnapshot(sampleLiveSnapshot());
		const serialized = JSON.stringify(anonymized);

		expect(serialized).not.toContain("신한은행");
		expect(serialized).not.toContain("김실명");
		expect(serialized).not.toContain("010-9876-5432");
		expect(serialized).not.toContain("우리집 앞");
		expect(anonymized.sheet.rows[1]).toStrictEqual(
			expect.arrayContaining([FRI_SERIAL, TIME_1900, "면제", "찬양팀"]),
		);
	});
});

describe(verifyMigrationSnapshot, () => {
	it("운영 스냅샷을 메모리에서 마이그레이션 검증하고 개인정보 없는 리포트를 만든다", async () => {
		const report = await verifyMigrationSnapshot(sampleLiveSnapshot(), NOW);
		const text = formatVerificationReport(report);

		expect(report.draft).toMatchObject({
			danglingTemplateKeys: [],
			matchesPublished: false,
			unmatchedHints: [],
		});
		expect(report.sheetMigration).toMatchObject({
			rowCount: 2,
			roundTripRowCount: 2,
			validationIssueCount: 0,
			paidBefore: { 납입: 1, 면제: 1 },
			paidAfter: { 납입: 1, 면제: 1 },
			tfTeamSelectedCount: 1,
		});
		expect(report.sheetMigration.rideModeCounts).toStrictEqual({
			offer: 1,
			pickup: 1,
		});
		expect(text).not.toContain("김실명");
		expect(text).not.toContain("010-9876-5432");
	});
});
