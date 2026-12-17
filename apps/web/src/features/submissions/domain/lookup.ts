import type { Answers } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";

/**
 * 신청 내역 찾기(이름 + 휴대폰 번호)의 순수 판단.
 * 찾은 내역은 화면에 보이지 않고 그 번호로 문자를 보낸다 (번호 주인만 링크를 받는다).
 */

/** 문자 한 통에 담는 신청 내역 수 (최근 신청부터) */
export const MAX_LOOKUP_ITEMS = 5;

const WHITESPACE = /\s+/gu;

/** 이름 비교용: 유니코드 정규화(NFC), 모든 공백 제거, 소문자 */
export function normalizePersonName(raw: string): string {
	return raw.normalize("NFC").replaceAll(WHITESPACE, "").toLowerCase();
}

/**
 * 휴대폰 번호로 찾을 수 있는 폼인지: 중복 판정 키(identity)가 휴대폰 질문이어야
 * 저장된 키(HMAC(formId:번호))를 번호만으로 다시 계산해 찾을 수 있다.
 */
export function isPhoneIdentified(definition: FormDefinition): boolean {
	const field = definition.fields.find(
		(item) => item.id === definition.identity.fieldId,
	);
	return field?.type === "phone";
}

/**
 * 답변에 입력한 이름이 있는지: 짧은 글 질문의 답 중 하나가 이름과 같으면 같은 사람으로 본다.
 * 짧은 글 질문이 없는 폼은 번호 일치만으로 본다 (문자는 어차피 그 번호로만 간다).
 */
export function answersMatchName(
	definition: FormDefinition,
	answers: Answers,
	name: string,
): boolean {
	const wanted = normalizePersonName(name);
	const textFields = definition.fields.filter(
		(field) => field.type === "short_text",
	);
	if (textFields.length === 0) {
		return true;
	}
	return textFields.some((field) => {
		const value = answers[field.id];
		return typeof value === "string" && normalizePersonName(value) === wanted;
	});
}

export interface LookupItem {
	formTitle: string;
	link: string;
	submittedAt: number;
}

/** 안내 문자 본문. 최근 신청부터 최대 MAX_LOOKUP_ITEMS개를 담는다. 없으면 null(보내지 않음) */
export function composeLookupSms(
	brand: string,
	items: readonly LookupItem[],
): string | null {
	if (items.length === 0) {
		return null;
	}
	const lines = items
		.toSorted((a, b) => b.submittedAt - a.submittedAt)
		.slice(0, MAX_LOOKUP_ITEMS)
		.map((item) => `- ${item.formTitle}\n${item.link}`);
	return [`[${brand}] 신청 내역 안내`, ...lines].join("\n");
}
