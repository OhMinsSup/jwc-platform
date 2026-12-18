import type { FormDefinitionInput } from "../definition/definition";
import { RETREAT_RIDE_FIELD_IDS, RETREAT_RIDE_FIELDS } from "./retreat-ride";

const AGE_GROUP_FIRST = 86;
const AGE_GROUP_LAST_NEXT_CENTURY = 8;

/** 08또래 ~ 86또래 (최신 또래순) */
function ageGroupOptions() {
	const years: number[] = [];
	for (let year = AGE_GROUP_LAST_NEXT_CENTURY; year >= 0; year -= 1) {
		years.push(year);
	}
	for (let year = 99; year >= AGE_GROUP_FIRST; year -= 1) {
		years.push(year);
	}
	return years.map((year) => {
		const label = `${String(year).padStart(2, "0")}또래`;
		return { value: `y${String(year).padStart(2, "0")}`, label };
	});
}

const IS_VIP = { op: "equals", fieldId: "is_vip", value: true } as const;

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
				"친구의 소개로 오시는 VIP 분은 회비 없이 함께하실 수 있어요.\n해당 여부를 알려주세요.",
			columnHeader: "VIP",
			required: true,
			trueLabel: "네, 초대받았어요",
			falseLabel: "아니요",
		},
		{
			id: "vip_welcome",
			type: "statement",
			label: "VIP로 초대받으셨어요",
			description: "회비 없이 참석하실 수 있어요.\n함께해 주셔서 감사합니다.",
			showIf: IS_VIP,
		},
		{
			id: "inviter",
			type: "short_text",
			label: "초대해 준 친구",
			description:
				"초대해 준 친구의 이름과 또래를 함께 적어주시면 연결해 드리기 좋아요.",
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
			description: "접수 확인과 명찰 제작에 사용될 실명을 입력해 주세요.",
			required: true,
			minLength: 2,
			maxLength: 20,
		},
		{
			id: "phone",
			type: "phone",
			label: "전화번호",
			description:
				"신청 완료 안내와 수정 링크를 문자로 보내드려요.\n본인 휴대전화 번호를 입력해 주세요.",
			columnHeader: "연락처",
			required: true,
			placeholder: "010-0000-0000",
		},
		{
			id: "gender",
			type: "single_choice",
			label: "성별",
			description: "숙소 배정에 참고할 성별을 선택해 주세요.",
			required: true,
			display: "chips",
			options: [
				{ value: "male", label: "남성" },
				{ value: "female", label: "여성" },
			],
		},
		{
			id: "age_group",
			type: "single_choice",
			label: "또래",
			description: "조 편성과 방 배정에 참고할 또래를 선택해 주세요.",
			required: true,
			display: "dropdown",
			options: ageGroupOptions(),
		},
		{
			id: "stay_type",
			type: "single_choice",
			label: "숙박 형태",
			description:
				"참석 일정에 따라 수련회 회비가 달라져요.\n해당하는 숙박 형태를 선택해 주세요.",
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
		...RETREAT_RIDE_FIELDS,
		{
			id: "tf_team",
			type: "multi_choice",
			label: "섬김 영역",
			description:
				"수련회를 함께 만들어 갈 섬김 영역을 골라 주세요.\n여러 팀을 중복 선택할 수 있고, 선택하지 않아도 괜찮아요.",
			columnHeader: "섬김 지원",
			required: false,
			options: [
				{ value: "admin", label: "행정팀" },
				{ value: "program", label: "프로그램팀" },
				{ value: "praise", label: "찬양팀" },
				{ value: "media", label: "미디어팀" },
				{ value: "caption", label: "자막팀" },
			],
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
				"age_group",
			],
		},
		{
			id: "attendance",
			title: "참석 및 이동 정보",
			fieldIds: ["stay_type", ...RETREAT_RIDE_FIELD_IDS],
		},
		{
			id: "support",
			title: "봉사 및 지원",
			fieldIds: ["tf_team"],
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
