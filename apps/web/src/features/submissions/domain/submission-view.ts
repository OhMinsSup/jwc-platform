import type { Answers } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { isDisplayOnly } from "@jwc/form-core/definition/fields";
import { formLayout } from "@jwc/form-core/definition/layout";
import { formatFieldValue } from "@jwc/form-core/field-types/values";
import {
	resolveVisibility,
	visibleFields,
} from "@jwc/form-core/logic/visibility";
import {
	computeAmount,
	exemptionOf,
	owesPayment,
} from "@jwc/form-core/payment";
import { createZoneClock } from "@jwc/form-core/time";

/**
 * 신청 내역(/r/$id) 화면의 순수 투영과 납입 상태 판정 (I/O 없음).
 */

const PHONE_MASK = /^(?<head>\d{3})-(?<middle>\d{3,4})-(?<tail>\d{4})$/u;

export function maskPhone(formatted: string): string {
	return formatted.replace(
		PHONE_MASK,
		(_, head: string, middle: string, tail: string) =>
			`${head}-${"*".repeat(middle.length)}-${tail}`,
	);
}

export interface SubmissionView {
	account: string | null;
	amount: number | null;
	/** 접수 중이면 수정하러 갈 신청서 주소, 마감·접수 전이면 null */
	editSlug: string | null;
	/** 회비 면제 응답이면 면제 이름 (예: "VIP") */
	exemption: string | null;
	formTitle: string;
	items: { label: string; value: string }[];
	paid: boolean;
	submittedAt: string;
}

export type SubmissionPaymentState = "paid" | "unpaid" | "free";

/** 회비 설정이 없으면 null. 0원(면제)은 입금을 기다리지 않는다 */
export function paymentStateOf(view: {
	amount: number | null;
	paid: boolean;
}): SubmissionPaymentState | null {
	if (view.amount === null) {
		return null;
	}
	if (!owesPayment(view.amount)) {
		return "free";
	}
	return view.paid ? "paid" : "unpaid";
}

/** 보이는 질문의 답변만 표시용 문자열로 바꾼다 (숨겨진 조건부 답변은 제외, 전화번호는 마스킹) */
function visibleItems(
	definition: FormDefinition,
	answers: Answers,
): SubmissionView["items"] {
	const layout = formLayout(definition);
	const visibility = resolveVisibility(layout, answers);
	const items: SubmissionView["items"] = [];
	for (const field of visibleFields(layout, visibility)) {
		const answer = answers[field.id];
		if (isDisplayOnly(field) || answer === undefined) {
			continue;
		}
		const value = formatFieldValue(field, answer);
		items.push({
			label: field.label,
			value: field.type === "phone" ? maskPhone(value) : value,
		});
	}
	return items;
}

export function buildSubmissionView(input: {
	accepting: boolean;
	answers: Answers;
	createdAt: number;
	definition: FormDefinition;
	paid: boolean;
	slug: string;
}): SubmissionView {
	const { answers, createdAt, definition, paid } = input;
	return {
		editSlug: input.accepting ? input.slug : null,
		formTitle: definition.title,
		submittedAt: createZoneClock(definition.timezone).dateTime(createdAt),
		paid,
		amount: computeAmount(definition, answers),
		exemption: exemptionOf(definition, answers),
		account: definition.payment?.account ?? null,
		items: visibleItems(definition, answers),
	};
}
