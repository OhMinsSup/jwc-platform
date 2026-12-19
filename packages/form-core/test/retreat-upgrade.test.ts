import { describe, expect, it } from "vite-plus/test";

import { parseFormDefinition } from "../src/definition/definition";
import type { FormDefinition } from "../src/definition/definition";
import {
	RETREAT_MIGRATION_PRESET,
	RETREAT_RIDE_FIELD_IDS,
} from "../src/samples/retreat-ride";
import { planRetreatDraftUpgrade } from "../src/samples/retreat-upgrade";
import { headerRow } from "../src/sheet/columns";
import { planSheetMigration } from "../src/sheet/migration";
import { retreat } from "./fixtures";

function legacyRetreatDefinition(): FormDefinition {
	const base = retreat();
	const parsed = parseFormDefinition({
		...base,
		title: "2027 겨울 수련회 (운영 중)",
		payment: {
			account: "카카오뱅크 3333-01-2345678 홍길동",
			amount: {
				kind: "byOption",
				fieldId: "stay_type",
				amounts: { full: 70_000, n2d3: 60_000, n1d2: 50_000, day: 40_000 },
			},
			exemption: base.payment?.exemption,
		},
		presentation: { mode: "chat", assistantName: "수련회 도우미" },
		fields: [
			...base.fields
				.filter(
					(field) =>
						!RETREAT_RIDE_FIELD_IDS.includes(field.id) &&
						field.id !== "tf_team",
				)
				.map((field) => {
					if (field.id === "inviter") {
						return {
							...field,
							description:
								"초대해 준 친구의 이름(또래·소속을 함께 적어주시면 좋아요)",
						};
					}
					if (field.id === "age_group" && field.type === "single_choice") {
						return { ...field, options: field.options.toReversed() };
					}
					return field;
				}),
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
				required: true,
				showIf: { op: "notEquals", fieldId: "stay_type", value: "full" },
			},
			{
				id: "arrival_note",
				type: "long_text",
				label: "추가 안내 사항",
				columnHeader: "픽업메모",
				showIf: { op: "notEquals", fieldId: "stay_type", value: "full" },
			},
			{
				id: "tf_team",
				type: "single_choice",
				label: "섬김 지원",
				columnHeader: "TF팀",
				options: [
					{ value: "none", label: "없음" },
					{ value: "admin", label: "행정팀" },
					{ value: "praise", label: "찬양팀" },
					{ value: "welcome", label: "새가족팀" },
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
				showIf: { op: "equals", fieldId: "can_ride", value: true },
			},
			{
				id: "allergy",
				type: "short_text",
				label: "알레르기 메모",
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
				fieldIds: ["tf_team", "can_ride", "ride_details", "allergy"],
			},
		],
	});
	if (!parsed.ok) {
		throw new Error(JSON.stringify(parsed.issues));
	}
	return parsed.definition;
}

describe(planRetreatDraftUpgrade, () => {
	it("기존 운영 설정·커스텀 질문·커스텀 팀 선택지를 유지하며 새 질문 구조로 변환한다", () => {
		const legacy = legacyRetreatDefinition();
		const plan = planRetreatDraftUpgrade(legacy);

		expect(plan.applicable).toBe(true);
		expect(plan.issues).toStrictEqual([]);
		expect(plan.definition.payment?.account).toBe(
			"카카오뱅크 3333-01-2345678 홍길동",
		);
		expect(plan.definition.presentation).toStrictEqual({
			mode: "chat",
			assistantName: "수련회 도우미",
		});
		const tfTeam = plan.definition.fields.find((f) => f.id === "tf_team");
		expect(tfTeam).toMatchObject({
			type: "multi_choice",
			label: "섬김 영역",
			columnHeader: "섬김 지원",
			options: [
				{ value: "admin", label: "행정팀" },
				{ value: "praise", label: "찬양팀" },
				{ value: "welcome", label: "새가족팀" },
			],
		});
	});

	it("또래 선택지를 최신 또래순(08또래 → 86또래)으로 정렬한다", () => {
		const plan = planRetreatDraftUpgrade(legacyRetreatDefinition());
		const age = plan.definition.fields.find((f) => f.id === "age_group");
		const labels =
			age?.type === "single_choice" ? age.options.map((o) => o.label) : [];
		expect(labels[0]).toBe("08또래");
		expect(labels.at(-1)).toBe("86또래");
		expect(plan.summary).toContain("'또래' 선택지를 최신 또래순으로 정렬");
	});

	it("소속을 제거하고 차량/픽업 분기를 참석 페이지에 배치하며 커스텀 질문은 보존한다", () => {
		const plan = planRetreatDraftUpgrade(legacyRetreatDefinition());
		const fieldIds = plan.definition.fields.map((field) => field.id);

		expect(fieldIds).not.toContain("department");
		expect(fieldIds).not.toContain("can_ride");
		expect(fieldIds).toContain("allergy");
		expect(plan.definition.pages[1]?.fieldIds).toStrictEqual([
			"stay_type",
			...RETREAT_RIDE_FIELD_IDS,
		]);
		expect(
			plan.definition.fields.find((f) => f.id === "inviter")?.description,
		).not.toContain("소속");
	});

	it("이미 최신 구조인 정의는 업그레이드 대상이 아니다 (멱등)", () => {
		const already = planRetreatDraftUpgrade(retreat());
		expect(already.applicable).toBe(false);
		expect(already.summary).toStrictEqual([]);
	});

	it("기존 구조의 구 추가 안내·또래 문구·출발장소 조건을 최신 구조로 정리하고 멱등을 유지한다", () => {
		const current = retreat();
		const oldOriginOnly: FormDefinition = {
			...current,
			fields: current.fields.map((field) => {
				if (field.id === "age_group") {
					return {
						...field,
						description: "조 편성과 방 배정에 참고할 또래를 선택해 주세요.",
					};
				}
				if (field.id === "ride_origin") {
					return {
						...field,
						description:
							"어디서 출발하시는지 선택해 주세요.\n기타를 선택하면 직접 입력할 수 있어요.",
					};
				}
				if (field.id === "ride_origin_other") {
					return {
						...field,
						showIf: { op: "equals", fieldId: "ride_origin", value: "other" },
					};
				}
				return field;
			}),
		};
		const withLegacyDetails: FormDefinition = {
			...oldOriginOnly,
			fields: [
				...oldOriginOnly.fields,
				{
					id: "ride_details",
					type: "long_text",
					label: "차량 지원 추가 안내",
					columnHeader: "차량정보",
					required: false,
					maxLength: 500,
					showIf: { op: "equals", fieldId: "ride_mode", value: "offer" },
				},
			],
			pages: oldOriginOnly.pages.map((page, index) =>
				index === 1
					? { ...page, fieldIds: [...page.fieldIds, "ride_details"] }
					: page,
			),
		};

		const upgraded = planRetreatDraftUpgrade(withLegacyDetails);
		expect(upgraded.issues).toStrictEqual([]);
		expect(
			upgraded.definition.fields.find((f) => f.id === "age_group")?.description,
		).toBe("본인의 또래를 선택해 주세요.");
		expect(
			upgraded.definition.fields.find((f) => f.id === "ride_origin")
				?.description,
		).toContain("수인분당선");
		expect(
			upgraded.definition.fields.some((f) => f.id === "ride_details"),
		).toBe(false);
		expect(planRetreatDraftUpgrade(upgraded.definition).applicable).toBe(false);
	});

	it("수련회와 무관한 일반 폼은 설명이 비어 있어도 수련회 업그레이드 대상이 아니다", () => {
		const parsed = parseFormDefinition({
			schemaVersion: 1,
			title: "일반 소모임 신청",
			timezone: "Asia/Seoul",
			identity: { fieldId: "phone" },
			fields: [
				{ id: "name", type: "short_text", label: "이름", required: true },
				{ id: "phone", type: "phone", label: "전화번호", required: true },
			],
			pages: [{ id: "p1", title: "기본", fieldIds: ["name", "phone"] }],
		});
		if (!parsed.ok) {
			throw new Error("generic fixture invalid");
		}
		const plan = planRetreatDraftUpgrade(parsed.definition);
		expect(plan.applicable).toBe(false);
		expect(plan.summary).toStrictEqual([]);
	});

	it("업그레이드된 정의와 이전 정의를 시트 마이그레이션 계획기에 넘기면 오류 0건으로 매핑된다", () => {
		const legacy = legacyRetreatDefinition();
		const upgraded = planRetreatDraftUpgrade(legacy).definition;
		const sheetPlan = planSheetMigration({
			targetDefinition: upgraded,
			previousDefinition: legacy,
			preset: RETREAT_MIGRATION_PRESET,
			sourceHeaders: headerRow(legacy),
			sourceRows: [],
		});
		expect(sheetPlan.needsMigration).toBe(true);
		expect(sheetPlan.columnChanges.added.map((c) => c.header)).toStrictEqual([
			"차량/픽업",
			"출발일자",
			"출발시간",
			"출발장소",
			"출발장소 상세",
			"탑승인원",
			"복귀운행",
			"픽업일자",
			"픽업시간",
			"픽업장소",
			"섬김 지원",
		]);
		expect(sheetPlan.columnChanges.removed.map((c) => c.header)).toContain(
			"TF팀",
		);
	});
});
