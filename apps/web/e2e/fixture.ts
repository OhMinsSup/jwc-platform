import type { FormDefinitionInput } from "@jwc/form-core/definition/definition";

/**
 * E2E 전용 폼. 사용자의 로컬 데이터와 섞이지 않게 고정 id/slug를 쓰고,
 * 시드할 때 이 폼(과 그 응답 키)만 지우고 다시 넣는다.
 */
export const E2E_FORM = {
	id: "e2e-public-form",
	slug: "e2e-public-form",
	versionId: "e2e-public-form-v1",
	sheetName: "e2e-public-form",
} as const;

/** 날짜 범위를 고정해 달력이 항상 같은 달(2030년 1월)로 열리게 한다 */
export const E2E_DEFINITION: FormDefinitionInput = {
	schemaVersion: 1,
	title: "E2E 신청서",
	description: "E2E 폼의 신청 안내입니다.",
	timezone: "Asia/Seoul",
	identity: { fieldId: "phone" },
	fields: [
		{
			id: "name",
			type: "short_text",
			label: "이름",
			required: true,
			maxLength: 20,
		},
		{ id: "phone", type: "phone", label: "전화번호", required: true },
		{
			id: "visit_date",
			type: "date",
			label: "방문 날짜",
			required: true,
			min: "2030-01-01",
			max: "2030-01-31",
		},
		{
			id: "has_note",
			type: "boolean",
			label: "추가 요청 여부",
			required: false,
			trueLabel: "추가 요청 있음",
			falseLabel: "추가 요청 없음",
		},
		{
			id: "note",
			type: "short_text",
			label: "추가 요청 내용",
			required: true,
			maxLength: 200,
			showIf: { op: "equals", fieldId: "has_note", value: true },
		},
	],
	pages: [
		{
			id: "basic",
			title: "기본 정보",
			fieldIds: ["name", "phone", "visit_date", "has_note", "note"],
		},
	],
};

/** 진입 질문(팝업)과 회비 면제를 쓰는 E2E 폼: 친구 초대 VIP는 무료, 그 외는 옵션별 회비 */
export const E2E_VIP_FORM = {
	id: "e2e-vip-form",
	slug: "e2e-vip-form",
	versionId: "e2e-vip-form-v1",
	sheetName: "e2e-vip-form",
} as const;

const IS_VIP = { op: "equals", fieldId: "is_vip", value: true } as const;

export const E2E_VIP_DEFINITION: FormDefinitionInput = {
	schemaVersion: 1,
	title: "E2E VIP 신청서",
	timezone: "Asia/Seoul",
	identity: { fieldId: "phone" },
	entry: { fieldId: "is_vip" },
	fields: [
		{
			id: "is_vip",
			type: "boolean",
			label: "친구의 소개로 초대받은 VIP이신가요?",
			description: "VIP는 회비 없이 참석합니다.",
			required: true,
			trueLabel: "네, 초대받았어요",
			falseLabel: "아니요",
		},
		{
			id: "inviter",
			type: "short_text",
			label: "초대해 준 친구",
			required: true,
			maxLength: 50,
			showIf: IS_VIP,
		},
		{
			id: "name",
			type: "short_text",
			label: "이름",
			required: true,
			maxLength: 20,
		},
		{ id: "phone", type: "phone", label: "전화번호", required: true },
		{
			id: "stay_type",
			type: "single_choice",
			label: "숙박 형태",
			required: true,
			display: "chips",
			options: [
				{ value: "full", label: "전참" },
				{ value: "day", label: "무박" },
			],
		},
	],
	pages: [
		{
			id: "basic",
			title: "기본 정보",
			fieldIds: ["is_vip", "inviter", "name", "phone", "stay_type"],
		},
	],
	payment: {
		account: "E2E 은행 000-0000",
		amount: {
			kind: "byOption",
			fieldId: "stay_type",
			amounts: { full: 65_000, day: 35_000 },
		},
		exemption: { fieldId: "is_vip", label: "VIP" },
	},
};
