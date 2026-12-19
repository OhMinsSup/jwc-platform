import type { FieldDef } from "../definition/fields";
import type { SheetMigrationPreset } from "../sheet/migration-suggest";

const RETREAT_START_DATE = "2027-01-14";
const RETREAT_END_DATE = "2027-01-17";

const RIDE_OFFER = {
	op: "equals",
	fieldId: "ride_mode",
	value: "offer",
} as const;

const RIDE_PICKUP = {
	op: "equals",
	fieldId: "ride_mode",
	value: "pickup",
} as const;

export const RIDE_ORIGIN_DETAIL_VALUES = ["suin_bundang", "other"] as const;

export const RIDE_ORIGIN_OTHER_FIELD: FieldDef = {
	id: "ride_origin_other",
	type: "short_text",
	label: "상세 출발 장소",
	description: "출발하시는 지하철역이나 구체적인 장소를 입력해 주세요.",
	columnHeader: "출발장소 상세",
	required: true,
	maxLength: 100,
	placeholder: "예) 수인분당선 죽전역 1번 출구, 판교역 등",
	showIf: {
		op: "all",
		conditions: [
			RIDE_OFFER,
			{
				op: "in",
				fieldId: "ride_origin",
				values: [...RIDE_ORIGIN_DETAIL_VALUES],
			},
		],
	},
};

/** 2027 수련회 차량 지원·픽업 분기 질문 목록 */
export const RETREAT_RIDE_FIELDS: readonly FieldDef[] = [
	{
		id: "ride_mode",
		type: "single_choice",
		label: "차량 지원 및 픽업",
		description:
			"이동 수단을 함께 조율해요.\n차량 지원이 가능하거나 픽업이 필요하면 선택해 주세요.\n해당 없으면 건너뛰셔도 돼요.",
		columnHeader: "차량/픽업",
		required: false,
		display: "cards",
		options: [
			{
				value: "offer",
				label: "차량 지원 가능",
				description: "함께 이동할 분을 태워드릴 수 있어요",
			},
			{
				value: "pickup",
				label: "픽업 요청",
				description: "역이나 교회에서 이동 지원이 필요해요",
			},
		],
	},
	{
		id: "ride_date",
		type: "date",
		label: "출발 희망 날짜",
		description: "차량 운행을 출발하시는 날짜를 달력에서 선택해 주세요.",
		columnHeader: "출발일자",
		required: true,
		min: RETREAT_START_DATE,
		max: RETREAT_END_DATE,
		showIf: RIDE_OFFER,
	},
	{
		id: "ride_time",
		type: "time",
		label: "출발 희망 시간",
		description: "출발 예정 시각을 선택해 주세요. (30분 단위)",
		columnHeader: "출발시간",
		required: true,
		stepMinutes: 30,
		showIf: RIDE_OFFER,
	},
	{
		id: "ride_origin",
		type: "single_choice",
		label: "출발 장소",
		description:
			"어디서 출발하시는지 선택해 주세요.\n수인분당선 지하철역이나 기타를 선택하면 구체적인 장소를 입력할 수 있어요.",
		columnHeader: "출발장소",
		required: true,
		display: "chips",
		options: [
			{ value: "church", label: "교회" },
			{ value: "gyeonggi_gwangju", label: "경기광주역" },
			{ value: "suin_bundang", label: "수인분당선 지하철역" },
			{ value: "other", label: "기타 (직접 입력)" },
		],
		showIf: RIDE_OFFER,
	},
	RIDE_ORIGIN_OTHER_FIELD,
	{
		id: "ride_seats",
		type: "single_choice",
		label: "태울 수 있는 인원",
		description: "운전자를 제외하고 함께 탑승할 수 있는 인원을 선택해 주세요.",
		columnHeader: "탑승인원",
		required: true,
		display: "chips",
		options: [
			{ value: "s1", label: "1명" },
			{ value: "s2", label: "2명" },
			{ value: "s3", label: "3명" },
			{ value: "s4plus", label: "4명 이상" },
		],
		showIf: RIDE_OFFER,
	},
	{
		id: "ride_return",
		type: "boolean",
		label: "복귀 시에도 운행 가능하신가요?",
		description:
			"수련회가 끝난 뒤 돌아갈 때도 함께 이동할 수 있는지 알려주세요.",
		columnHeader: "복귀운행",
		required: true,
		trueLabel: "네, 복귀도 가능해요",
		falseLabel: "출발(편도)만 가능해요",
		showIf: RIDE_OFFER,
	},
	{
		id: "pickup_date",
		type: "date",
		label: "참석(픽업) 희망 날짜",
		description: "픽업을 원하시는 날짜를 달력에서 선택해 주세요.",
		columnHeader: "픽업일자",
		required: true,
		min: RETREAT_START_DATE,
		max: RETREAT_END_DATE,
		showIf: RIDE_PICKUP,
	},
	{
		id: "pickup_time",
		type: "time",
		label: "참석(픽업) 희망 시간",
		description: "픽업 장소에 도착하시는 시간을 선택해 주세요. (30분 단위)",
		columnHeader: "픽업시간",
		required: true,
		stepMinutes: 30,
		showIf: RIDE_PICKUP,
	},
	{
		id: "pickup_place",
		type: "single_choice",
		label: "픽업 장소",
		description: "픽업 차량을 탑승하실 장소를 선택해 주세요.",
		columnHeader: "픽업장소",
		required: true,
		display: "chips",
		options: [
			{ value: "gyeonggi_gwangju", label: "경기광주역" },
			{ value: "suin_bundang", label: "수인분당선 지하철역" },
			{ value: "church", label: "교회" },
		],
		showIf: RIDE_PICKUP,
	},
];

export const RETREAT_RIDE_FIELD_IDS: readonly string[] =
	RETREAT_RIDE_FIELDS.map((field) => field.id);

export const LEGACY_UNSTRUCTURED_RIDE_IDS = [
	"arrival_at",
	"arrival_note",
	"can_ride",
] as const;

const RETIRED_STRUCTURED_RIDE_IDS = ["ride_details"] as const;

export const REPLACED_RETREAT_RIDE_IDS: readonly string[] = [
	...LEGACY_UNSTRUCTURED_RIDE_IDS,
	...RETIRED_STRUCTURED_RIDE_IDS,
	...RETREAT_RIDE_FIELD_IDS,
];

const KNOWN_RETREAT_FIELD_IDS: readonly string[] = [
	"department",
	"tf_team",
	...REPLACED_RETREAT_RIDE_IDS,
];

function containsId(ids: readonly string[], target: string): boolean {
	for (const candidate of ids) {
		if (candidate === target) {
			return true;
		}
	}
	return false;
}

/** 수련회 양식 계열의 표준·레거시 질문 ID인지 판별한다 */
export function isKnownRetreatFieldId(id: string): boolean {
	return containsId(KNOWN_RETREAT_FIELD_IDS, id);
}

const RIDE_OFFER_VALUES = ["가능", "예", "TRUE", "true"] as const;
const LEGACY_ARRIVAL_HEADERS = [
	"참석일자",
	"참석시간",
	"참석일시",
	"픽업메모",
] as const;

/** 2027 수련회 응답 시트 열 매핑 규칙 프리셋 */
export const RETREAT_MIGRATION_PRESET: SheetMigrationPreset = {
	legacyFieldHeaders: {
		tf_team: ["TF팀"],
	},
	retiredHeaders: [
		"소속",
		"차량지원",
		"차량정보",
		"픽업일시",
		...LEGACY_ARRIVAL_HEADERS,
	],
	deriveChoiceRules: [
		{
			targetFieldIds: ["ride_mode"],
			targetHeaders: ["차량/픽업"],
			offerHeader: "차량지원",
			offerValues: RIDE_OFFER_VALUES,
			offerOptionValues: ["offer"],
			offerOptionLabels: ["차량 지원 가능"],
			fallbackHeaders: LEGACY_ARRIVAL_HEADERS,
			fallbackOptionValues: ["pickup"],
			fallbackOptionLabels: ["픽업 요청"],
		},
	],
	conditionalCopyRules: [
		{
			targetFieldIds: ["ride_date"],
			targetHeaders: ["출발일자"],
			sourceHeader: "참석일자",
			when: { header: "차량지원", values: RIDE_OFFER_VALUES, match: "only" },
			description: "차량 지원 응답의 '참석일자'에서 옮김",
		},
		{
			targetFieldIds: ["ride_time"],
			targetHeaders: ["출발시간"],
			sourceHeader: "참석시간",
			when: { header: "차량지원", values: RIDE_OFFER_VALUES, match: "only" },
			description: "차량 지원 응답의 '참석시간'에서 옮김",
		},
		{
			targetFieldIds: ["pickup_date"],
			targetHeaders: ["픽업일자"],
			sourceHeader: "참석일자",
			when: { header: "차량지원", values: RIDE_OFFER_VALUES, match: "skip" },
			description: "픽업 요청 응답의 '참석일자'에서 옮김",
		},
		{
			targetFieldIds: ["pickup_time"],
			targetHeaders: ["픽업시간"],
			sourceHeader: "참석시간",
			when: { header: "차량지원", values: RIDE_OFFER_VALUES, match: "skip" },
			description: "픽업 요청 응답의 '참석시간'에서 옮김",
		},
	],
};

const RETREAT_SIGNATURE_FIELD_IDS = [
	"stay_type",
	"tf_team",
	"ride_mode",
	"can_ride",
	"department",
	"arrival_at",
] as const;

/** 수련회 양식 계열 질문이 포함되어 있는지 판별한다 */
export function hasRetreatSignature(fields: readonly FieldDef[]): boolean {
	return fields.some((field) =>
		containsId(RETREAT_SIGNATURE_FIELD_IDS, field.id),
	);
}

/** 수련회 양식 계열 정의일 때만 수련회 시트 매핑 프리셋을 반환한다 */
export function migrationPresetForFields(
	fields: readonly FieldDef[],
): SheetMigrationPreset | undefined {
	return hasRetreatSignature(fields) ? RETREAT_MIGRATION_PRESET : undefined;
}
