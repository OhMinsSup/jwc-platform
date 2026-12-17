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

/** OpenBot 에이전트 채팅 모드 E2E 폼: 선택지 키캡·필 컴포저·장문·확인·제출 반응형 검수용 */
export const E2E_CHAT_FORM = {
	id: "e2e-chat-form",
	slug: "e2e-chat-form",
	versionId: "e2e-chat-form-v1",
	sheetName: "e2e-chat-form",
} as const;

export const E2E_CHAT_DEFINITION: FormDefinitionInput = {
	schemaVersion: 1,
	title: "E2E 에이전트 채팅 신청서",
	description: "대화하듯 한 가지씩 편하게 답해 주세요.",
	timezone: "Asia/Seoul",
	identity: { fieldId: "phone" },
	presentation: {
		mode: "chat",
		assistantName: "수련회 안내 도우미",
		welcomeMessage: "안녕하세요! 몇 가지만 답해 주시면 바로 접수됩니다.",
	},
	fields: [
		{
			id: "attend",
			type: "single_choice",
			label: "참석 유형을 골라 주세요",
			required: true,
			display: "chips",
			options: [
				{
					value: "full",
					label: "전 일정 참석 (2박 3일)",
					description: "숙소와 식사가 모두 포함됩니다.",
				},
				{
					value: "day",
					label: "당일 참석",
					description: "토요일 프로그램만 함께합니다.",
				},
			],
		},
		{
			id: "name",
			type: "short_text",
			label: "이름을 알려 주세요",
			required: true,
			maxLength: 30,
		},
		{
			id: "phone",
			type: "phone",
			label: "안내 문자를 받을 휴대전화 번호",
			required: true,
		},
		{
			id: "pickup_at",
			type: "datetime",
			label: "참석(픽업) 희망 일시",
			required: false,
			stepMinutes: 30,
		},
		{
			id: "memo",
			type: "long_text",
			label: "함께 나누고 싶은 요청 사항이 있나요?",
			required: false,
			maxLength: 300,
		},
	],
	pages: [
		{
			id: "chat-basic",
			title: "기본 정보",
			fieldIds: ["attend", "name", "phone", "pickup_at", "memo"],
		},
	],
};

/** 목록에 보이지 않고 링크로만 들어오는 폼 (질문은 기본 E2E 폼과 같다) */
export const E2E_LINK_ONLY_FORM = {
	id: "e2e-link-only-form",
	slug: "e2e-link-only-form",
	versionId: "e2e-link-only-form-v1",
	sheetName: "e2e-link-only-form",
} as const;

export const E2E_LINK_ONLY_DEFINITION: FormDefinitionInput = {
	...E2E_DEFINITION,
	title: "E2E 링크 전용 신청서",
};
