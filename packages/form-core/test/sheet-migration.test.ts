import { describe, expect, it } from "vite-plus/test";

import { parseFormDefinition } from "../src/definition/definition";
import type { FormDefinition } from "../src/definition/definition";
import {
	RETREAT_MIGRATION_PRESET,
	RETREAT_RIDE_FIELD_IDS,
} from "../src/samples/retreat-ride";
import { headerRow, sheetPlan } from "../src/sheet/columns";
import { planSheetMigration } from "../src/sheet/migration";
import { createSheetRowParser } from "../src/sheet/rows";
import { retreat } from "./fixtures";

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
	"방배정",
];

// 2027-01-15(금) = 46402, 19:00 = 19/24
const FRI_SERIAL = 46_402;
const TIME_1900 = 19 / 24;

function previousRetreatDefinition(): FormDefinition {
	const target = retreat();
	const parsed = parseFormDefinition({
		...target,
		fields: [
			...target.fields.filter(
				(field) =>
					!RETREAT_RIDE_FIELD_IDS.includes(field.id) && field.id !== "tf_team",
			),
			{
				id: "department",
				type: "single_choice",
				label: "소속",
				required: true,
				options: [
					{ value: "youth1", label: "청년1부" },
					{ value: "youth2", label: "청년2부" },
				],
			},
			{
				id: "arrival_at",
				type: "datetime",
				label: "참석(픽업) 희망 일시",
				columnHeader: "참석일시",
			},
			{
				id: "arrival_note",
				type: "long_text",
				label: "추가 안내 사항",
				columnHeader: "픽업메모",
			},
			{
				id: "tf_team",
				type: "single_choice",
				label: "섬김 지원",
				columnHeader: "TF팀",
				options: [
					{ value: "none", label: "없음" },
					{ value: "praise", label: "찬양팀" },
				],
			},
			{
				id: "can_ride",
				type: "boolean",
				label: "차량 지원 가능 여부",
				columnHeader: "차량지원",
				trueLabel: "가능",
				falseLabel: "불가",
			},
			{
				id: "ride_details",
				type: "long_text",
				label: "차량 지원 상세",
				columnHeader: "차량정보",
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
	});
	if (!parsed.ok) {
		throw new Error(JSON.stringify(parsed.issues));
	}
	return parsed.definition;
}

describe(planSheetMigration, () => {
	const target = retreat();
	const previous = previousRetreatDefinition();

	it("구 수련회 시트를 새 컬럼 구조로 변환하고 운영자 열은 보존하며 파싱 오류 0건을 보장한다", () => {
		const sourceRows = [
			// 1) 차량 지원 가능 + TF팀 "없음" → 차량/픽업="차량 지원 가능", TF팀="", 픽업일시=""
			[
				"sub_1",
				"2026년 12월 01일 (화) 10:00",
				"아니요",
				"",
				"김운전",
				"010-1111-2222",
				"남성",
				"청년1부",
				"95또래",
				"2박3일",
				FRI_SERIAL,
				TIME_1900,
				"",
				"없음",
				"가능",
				"금 19시 교회 출발 3명",
				"납입",
				"101호",
			],
			// 2) 부분 참석 픽업 요청 + TF팀 "찬양팀" → 차량/픽업="픽업 요청", 픽업일시="금 – 19:00 – 경기광주역"
			[
				"sub_2",
				"2026년 12월 01일 (화) 11:00",
				"네, 초대받았어요",
				"이친구",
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
				"면제",
				"202호",
			],
			// 3) ID 없는 운영자 합계 행 → 건너뛰고 카운트
			["", "합계", "", "", "2명"],
		];

		const plan = planSheetMigration({
			targetDefinition: target,
			previousDefinition: previous,
			preset: RETREAT_MIGRATION_PRESET,
			sourceHeaders: LEGACY_HEADERS,
			sourceRows,
		});

		expect(plan.needsMigration).toBe(true);
		expect(plan.targetHeaders).toStrictEqual([...headerRow(target), "방배정"]);
		expect(plan.rowCount).toBe(2);
		expect(plan.skippedNonIdRowCount).toBe(1);
		expect(plan.validationIssueCount).toBe(0);
	});

	it("변환된 행을 새 정의의 파서로 읽으면 차량 지원·픽업·다중선택·납입여부가 정확히 복원된다", () => {
		const sourceRows = [
			[
				"sub_1",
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
				"101호",
			],
			[
				"sub_2",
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
				"202호",
			],
		];

		const plan = planSheetMigration({
			targetDefinition: target,
			previousDefinition: previous,
			preset: RETREAT_MIGRATION_PRESET,
			sourceHeaders: LEGACY_HEADERS,
			sourceRows,
		});
		const parseRow = createSheetRowParser(
			sheetPlan(target),
			plan.targetHeaders,
		);
		const driver = parseRow((plan.migratedRows[0] ?? []).map((c) => c ?? ""));
		const rider = parseRow((plan.migratedRows[1] ?? []).map((c) => c ?? ""));

		expect(driver.answers).toMatchObject({
			ride_mode: "offer",
			ride_details: "금 19시 교회 출발 3명",
		});
		expect(driver.answers.tf_team).toBeUndefined();
		expect(driver.paid).toBe(true);
		expect(rider.answers).toMatchObject({
			ride_mode: "pickup",
			pickup_date: "2027-01-15",
			pickup_time: "19:00",
			tf_team: ["praise"],
		});
		expect(rider.errors).toStrictEqual({});
	});

	it("운영자가 삭제된 질문 열('소속')을 유지하도록 선택하면 새 탭 오른쪽에 남긴다", () => {
		const plan = planSheetMigration({
			targetDefinition: target,
			previousDefinition: previous,
			preset: RETREAT_MIGRATION_PRESET,
			sourceHeaders: LEGACY_HEADERS,
			sourceRows: [],
			preserveExtraHeaders: ["소속", "방배정"],
		});
		expect(plan.targetHeaders.slice(-2)).toStrictEqual(["소속", "방배정"]);
		expect(plan.columnChanges.removed.map((c) => c.header)).not.toContain(
			"소속",
		);
	});

	it("이미 최신 구조와 일치하고 변환할 값이 없으면 needsMigration은 false다", () => {
		const headers = headerRow(target);
		const plan = planSheetMigration({
			targetDefinition: target,
			sourceHeaders: headers,
			sourceRows: [],
		});
		expect(plan.needsMigration).toBe(false);
		expect(plan.targetHeaders).toStrictEqual(headers);
	});
});
