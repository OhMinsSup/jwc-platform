import { parseFormDefinition } from "../src/definition/definition";
import type { FormDefinition } from "../src/definition/definition";
import { retreat2026Definition } from "../src/samples/retreat-2026";

export function retreat(): FormDefinition {
	const parsed = parseFormDefinition(retreat2026Definition);
	if (!parsed.ok) {
		throw new Error(JSON.stringify(parsed.issues));
	}
	return parsed.definition;
}

export function retreatWithDateTime(): FormDefinition {
	const base = retreat();
	const parsed = parseFormDefinition({
		...base,
		fields: [
			...base.fields,
			{
				id: "arrival_at",
				type: "datetime",
				label: "참석(픽업) 희망 일시",
				columnHeader: "참석일시",
				min: "2027-01-14T06:00",
				max: "2027-01-17T22:00",
				stepMinutes: 30,
			},
			{
				id: "arrival_note",
				type: "long_text",
				label: "추가 안내 사항",
				columnHeader: "픽업메모",
			},
		],
		pages: base.pages.map((page) =>
			page.id === "attendance"
				? {
						...page,
						fieldIds: [...page.fieldIds, "arrival_at", "arrival_note"],
					}
				: page,
		),
	});
	if (!parsed.ok) {
		throw new Error("datetime fixture invalid");
	}
	return parsed.definition;
}

export const validRetreatAnswers = {
	is_vip: false,
	name: "홍길동",
	phone: "010-1234-5678",
	gender: "male",
	age_group: "y95",
	stay_type: "n1d2",
	ride_mode: "pickup",
	pickup_date: "2027-01-15",
	pickup_time: "19:00",
	pickup_place: "gyeonggi_gwangju",
	tf_team: ["praise", "media"],
};
