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
				values: ["suin_bundang", "other"],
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
				value: "suin_bundang",
			},
		],
	},
};
