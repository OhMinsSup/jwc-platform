import type { AnswerValue } from "../answers/value";
import { isEmptyAnswer } from "../answers/value";
import type { Condition } from "../definition/condition";

/**
 * 표시 조건을 슬롯 번호로 바꾼 것. 평가는 슬롯 순서 값 배열을 번호로 읽는다.
 * 정의에 없는 질문을 가리키면 slot은 -1이고 "답 없음"으로 평가된다.
 */
export type SlotCondition =
	| { op: "equals"; slot: number; value: string | number | boolean }
	| { op: "notEquals"; slot: number; value: string | number | boolean }
	| { op: "in"; slot: number; values: readonly string[] }
	| { op: "answered"; slot: number }
	| { op: "all"; conditions: readonly SlotCondition[] }
	| { op: "any"; conditions: readonly SlotCondition[] }
	| { op: "not"; condition: SlotCondition };

export type SlotValues = readonly (AnswerValue | undefined)[];

export function toSlotCondition(
	condition: Condition,
	slotOf: ReadonlyMap<string, number>,
): SlotCondition {
	if (condition.op === "all" || condition.op === "any") {
		return {
			op: condition.op,
			conditions: condition.conditions.map((c) => toSlotCondition(c, slotOf)),
		};
	}
	if (condition.op === "not") {
		return {
			op: "not",
			condition: toSlotCondition(condition.condition, slotOf),
		};
	}
	const { fieldId, ...rest } = condition;
	return { ...rest, slot: slotOf.get(fieldId) ?? -1 };
}

function matches(
	answer: AnswerValue | undefined,
	expected: string | number | boolean,
): boolean {
	if (Array.isArray(answer)) {
		return answer.includes(String(expected));
	}
	return answer === expected;
}

/** 조건식 평가. 답이 없으면 "일치하지 않음"으로 본다 */
export function evaluateCondition(
	condition: SlotCondition,
	values: SlotValues,
): boolean {
	switch (condition.op) {
		case "equals": {
			return matches(values[condition.slot], condition.value);
		}
		case "notEquals": {
			return !matches(values[condition.slot], condition.value);
		}
		case "in": {
			const answer = values[condition.slot];
			return condition.values.some((value) => matches(answer, value));
		}
		case "answered": {
			return !isEmptyAnswer(values[condition.slot]);
		}
		case "all": {
			return condition.conditions.every((c) => evaluateCondition(c, values));
		}
		case "any": {
			return condition.conditions.some((c) => evaluateCondition(c, values));
		}
		case "not": {
			return !evaluateCondition(condition.condition, values);
		}
		default: {
			return false;
		}
	}
}
