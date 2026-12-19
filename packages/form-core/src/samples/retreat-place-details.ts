import type { Condition } from "../definition/condition";
import type { FieldDef } from "../definition/fields";

export const RIDE_OFFER = {
	op: "equals",
	fieldId: "ride_mode",
	value: "offer",
} as const;

export const RIDE_PICKUP = {
	op: "equals",
	fieldId: "ride_mode",
	value: "pickup",
} as const;

export interface PlaceDetailSpec {
	anchorFieldId: string;
	detailField: FieldDef;
	modeValue: "offer" | "pickup";
	summary: string;
	triggerValues: readonly string[];
}

const RIDE_ORIGIN_DETAIL_VALUES = ["suin_bundang", "other"] as const;
const PICKUP_STATION_TRIGGER_VALUES = ["suin_bundang"] as const;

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

export const PICKUP_STATION_FIELD: FieldDef = {
	id: "pickup_station",
	type: "short_text",
	label: "픽업 지하철역",
	description: "픽업을 원하시는 수인분당선 역과 출구를 입력해 주세요.",
	columnHeader: "픽업역",
	required: true,
	maxLength: 100,
	placeholder: "예) 죽전역 1번 출구, 야탑역 등",
	showIf: {
		op: "all",
		conditions: [
			RIDE_PICKUP,
			{
				op: "equals",
				fieldId: "pickup_place",
				value: PICKUP_STATION_TRIGGER_VALUES[0],
			},
		],
	},
};

export const RETREAT_PLACE_DETAIL_SPECS: readonly PlaceDetailSpec[] = [
	{
		anchorFieldId: "ride_origin",
		detailField: RIDE_ORIGIN_OTHER_FIELD,
		modeValue: "offer",
		summary:
			"차량 지원 출발 장소에서 수인분당선·기타 선택 시 상세 출발 장소 입력 질문 추가",
		triggerValues: RIDE_ORIGIN_DETAIL_VALUES,
	},
	{
		anchorFieldId: "pickup_place",
		detailField: PICKUP_STATION_FIELD,
		modeValue: "pickup",
		summary:
			"픽업 장소에서 수인분당선 지하철역 선택 시 픽업 지하철역 입력 질문 추가",
		triggerValues: PICKUP_STATION_TRIGGER_VALUES,
	},
];

function matchesAnchorCondition(
	cond: Condition,
	spec: PlaceDetailSpec,
): boolean {
	if (cond.op === "equals" && cond.fieldId === spec.anchorFieldId) {
		return (
			spec.triggerValues.length === 1 && cond.value === spec.triggerValues[0]
		);
	}
	if (cond.op === "in" && cond.fieldId === spec.anchorFieldId) {
		return spec.triggerValues.every((value) => cond.values.includes(value));
	}
	return false;
}

function hasPlaceDetailCondition(
	field: FieldDef,
	spec: PlaceDetailSpec,
): boolean {
	if (field.showIf?.op !== "all") {
		return false;
	}
	const hasModeGuard = field.showIf.conditions.some(
		(cond) =>
			cond.op === "equals" &&
			cond.fieldId === "ride_mode" &&
			cond.value === spec.modeValue,
	);
	const hasAnchorMatch = field.showIf.conditions.some((cond) =>
		matchesAnchorCondition(cond, spec),
	);
	return hasModeGuard && hasAnchorMatch;
}

/** 기준 선택 질문이 있을 때 상세 장소 질문 추가·조건 갱신이 필요한지 판별한다 */
export function needsPlaceDetail(
	fields: readonly FieldDef[],
	spec: PlaceDetailSpec,
): boolean {
	let anchor: FieldDef | undefined;
	let existing: FieldDef | undefined;
	for (const field of fields) {
		if (field.id === spec.anchorFieldId) {
			anchor = field;
		} else if (field.id === spec.detailField.id) {
			existing = field;
		}
	}
	if (
		anchor?.type !== "single_choice" ||
		!anchor.options.some((opt) => spec.triggerValues.includes(opt.value))
	) {
		return false;
	}
	return !existing || !hasPlaceDetailCondition(existing, spec);
}
