import type { FormDefinitionInput } from "../definition/definition";

const AGE_GROUP_FIRST = 86;
const AGE_GROUP_LAST_NEXT_CENTURY = 8;

/** 86또래 ~ 08또래 */
function ageGroupOptions() {
	const years: number[] = [];
	for (let year = AGE_GROUP_FIRST; year <= 99; year += 1) {
		years.push(year);
	}
	for (let year = 0; year <= AGE_GROUP_LAST_NEXT_CENTURY; year += 1) {
		years.push(year);
	}
	return years.map((year) => {
		const label = `${String(year).padStart(2, "0")}또래`;
		return { value: `y${String(year).padStart(2, "0")}`, label };
	});
}

const IS_VIP = { op: "equals", fieldId: "is_vip", value: true } as const;

const PARTIAL_ATTENDANCE = {
	op: "notEquals",
	fieldId: "stay_type",
	value: "full",
} as const;

/**
 * 2027 겨울 청년부 수련회 신청서 (2027년 1월 14일(목) ~ 1월 17일(일), 광림수도원).
 * 회비: 3박4일 65,000 / 2박3일 55,000 / 1박2일 45,000 / 무박 35,000. 친구 초대 VIP는 무료(진입 질문 is_vip).
 */
export const retreat2026Definition: FormDefinitionInput = {
	schemaVersion: 1,
	title: "2027 겨울 청년부 수련회",
	description:
		"2027년 1월 14일(목) ~ 1월 17일(일) 광림수도원에서 진행되는 청년부 수련회에 초대합니다.",
	timezone: "Asia/Seoul",
	closesAt: "2027-01-10T23:59",
	identity: { fieldId: "phone" },
	contact: { phoneFieldId: "phone" },
	entry: { fieldId: "is_vip" },
	fields: [
		{
			id: "is_vip",
			type: "boolean",
			label: "친구의 소개로 초대받은 VIP이신가요?",
			description:
				"VIP로 초대받으셨다면 회비 없이 참석하실 수 있어요. 초대해 준 친구를 알려주세요.",
			columnHeader: "VIP",
			required: true,
			trueLabel: "네, 초대받았어요",
			falseLabel: "아니요",
		},
		{
			id: "vip_welcome",
			type: "statement",
			label: "VIP로 초대받으셨어요",
			description: "회비 없이 참석하실 수 있어요. 함께해 주셔서 감사합니다.",
			showIf: IS_VIP,
		},
		{
			id: "inviter",
			type: "short_text",
			label: "초대해 준 친구",
			description: "초대해 준 친구의 이름(또래·소속을 함께 적어주시면 좋아요)",
			columnHeader: "초대자",
			required: true,
			maxLength: 50,
			placeholder: "예: 홍길동 (95또래)",
			showIf: IS_VIP,
		},
		{
			id: "name",
			type: "short_text",
			label: "이름",
			required: true,
			minLength: 2,
			maxLength: 20,
		},
		{
			id: "phone",
			type: "phone",
			label: "전화번호",
			columnHeader: "연락처",
			required: true,
			placeholder: "010-0000-0000",
		},
		{
			id: "gender",
			type: "single_choice",
			label: "성별",
			required: true,
			display: "chips",
			options: [
				{ value: "male", label: "남성" },
				{ value: "female", label: "여성" },
			],
		},
		{
			id: "department",
			type: "single_choice",
			label: "소속",
			required: true,
			display: "chips",
			options: [
				{ value: "youth1", label: "청년1부" },
				{ value: "youth2", label: "청년2부" },
				{ value: "other", label: "기타" },
			],
		},
		{
			id: "age_group",
			type: "single_choice",
			label: "또래",
			required: true,
			display: "dropdown",
			options: ageGroupOptions(),
		},
		{
			id: "stay_type",
			type: "single_choice",
			label: "숙박 형태",
			columnHeader: "숙박형태",
			required: true,
			display: "cards",
			options: [
				{ value: "full", label: "3박4일", description: "전체 일정 참석" },
				{ value: "n2d3", label: "2박3일", description: "부분 참석" },
				{ value: "n1d2", label: "1박2일", description: "부분 참석" },
				{ value: "day", label: "무박", description: "숙박 없이 당일만 참석" },
			],
		},
		{
			id: "arrival_at",
			type: "datetime",
			label: "참석(픽업) 희망 일시",
			columnHeader: "참석일시",
			required: true,
			min: "2027-01-14T06:00",
			max: "2027-01-17T22:00",
			stepMinutes: 30,
			showIf: PARTIAL_ATTENDANCE,
		},
		{
			id: "arrival_note",
			type: "long_text",
			label: "추가 안내 사항",
			columnHeader: "픽업메모",
			maxLength: 500,
			placeholder: "예: 금요일 저녁 7시 이후 도착 예정",
			showIf: PARTIAL_ATTENDANCE,
		},
		{
			id: "tf_team",
			type: "single_choice",
			label: "섬김 지원",
			columnHeader: "TF팀",
			display: "chips",
			options: [
				{ value: "none", label: "없음" },
				{ value: "admin", label: "행정팀" },
				{ value: "program", label: "프로그램팀" },
				{ value: "praise", label: "찬양팀" },
				{ value: "media", label: "미디어팀" },
				{ value: "caption", label: "자막팀" },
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
			maxLength: 500,
			placeholder: "탑승 가능 인원, 출발 위치 등",
			showIf: { op: "equals", fieldId: "can_ride", value: true },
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
	payment: {
		account: "계좌 정보를 관리자 화면에서 입력하세요",
		amount: {
			kind: "byOption",
			fieldId: "stay_type",
			amounts: { full: 65_000, n2d3: 55_000, n1d2: 45_000, day: 35_000 },
		},
		exemption: {
			fieldId: "is_vip",
			label: "VIP",
			notifications: {
				onCreate:
					"[죽전우리교회 청년부]\n{{name}}님, VIP로 수련회 신청완료\n초대해 준 친구: {{inviter}}\n회비 없이 참석하실 수 있어요.\n{{link}}",
				onUpdate:
					"[죽전우리교회 청년부]\n{{name}}님, 수정완료.\n초대해 준 친구: {{inviter}}\n{{link}}",
			},
		},
	},
	notifications: {
		onCreate:
			"[죽전우리교회 청년부]\n{{name}}님, 수련회 신청완료\n금액: {{amount}}원 ({{stay_type}})\n계좌: {{account}}\n{{link}}",
		onUpdate:
			"[죽전우리교회 청년부]\n{{name}}님, 수정완료.\n금액: {{amount}}원 ({{stay_type}})\n계좌: {{account}}\n{{link}}",
	},
	completionMessage:
		"신청이 완료되었습니다. 문자로 안내드린 계좌로 회비를 입금해주세요.",
};
