import type { FormDefinition } from "../definition/definition";
import { isDisplayOnly } from "../definition/fields";
import { formLayout } from "../definition/layout";
import type { FormLayout } from "../definition/layout";
import { pageIndexOf, resolveVisibility } from "../logic/visibility";
import type { Answers } from "./value";
import { isEmptyAnswer } from "./value";

const REQUIRED_MESSAGE = "필수 항목입니다";

export type AnswerValidation =
	| { ok: true; answers: Answers }
	| { ok: false; errors: Record<string, string>; answers: Answers };

function validateSlotRange(
	layout: FormLayout,
	raw: Record<string, unknown>,
	start: number,
	end: number,
): AnswerValidation {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 표시 판정은 값을 비교/복사만 하고, 남는 값은 아래 슬롯 검사기가 하나씩 검증한다
	const visibility = resolveVisibility(layout, raw as Answers, end);
	const answers: Answers = {};
	const errors: Record<string, string> = {};

	for (let slot = start; slot < end; slot += 1) {
		const field = layout.fields[slot];
		const check = layout.checkers[slot];
		if (
			!(field && check) ||
			visibility.fieldVisible[slot] !== 1 ||
			isDisplayOnly(field)
		) {
			continue;
		}
		const { id } = field;
		const value = visibility.answers[id];
		if (isEmptyAnswer(value)) {
			if (field.required) {
				errors[id] = REQUIRED_MESSAGE;
			}
			continue;
		}
		const checked = check(value);
		if (checked.ok) {
			answers[id] = checked.value;
		} else {
			errors[id] = checked.message;
		}
	}

	return Object.keys(errors).length === 0
		? { ok: true, answers }
		: { ok: false, errors, answers };
}

/**
 * 전체 답변 검증.
 * 표시되지 않는 필드의 답변은 제거하고 정규화된 값만 반환한다.
 */
export function validateAnswers(
	definition: FormDefinition,
	raw: Record<string, unknown>,
	layout: FormLayout = formLayout(definition),
): AnswerValidation {
	return validateSlotRange(layout, raw, 0, layout.fields.length);
}

/** 페이지 하나의 슬롯 구간만 검사한다 */
export function validatePage(
	layout: FormLayout,
	raw: Record<string, unknown>,
	pageId: string,
): AnswerValidation {
	const pageIndex = pageIndexOf(layout, pageId);
	if (pageIndex < 0) {
		return { ok: true, answers: {} };
	}
	const start = layout.pageStart[pageIndex] ?? 0;
	const end = layout.pageStart[pageIndex + 1] ?? 0;
	return validateSlotRange(layout, raw, start, end);
}

/** 필드 하나만 검사한다 (그 슬롯 앞까지만 표시를 판정한다) */
export function validateField(
	layout: FormLayout,
	raw: Record<string, unknown>,
	fieldId: string,
): AnswerValidation {
	const slot = layout.slotOf.get(fieldId);
	if (slot === undefined) {
		return { ok: true, answers: {} };
	}
	return validateSlotRange(layout, raw, slot, slot + 1);
}
