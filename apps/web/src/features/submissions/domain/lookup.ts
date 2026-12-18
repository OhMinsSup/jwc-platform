import type { Answers } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";

/**
 * 신청 내역 불러오기(이름 + 휴대폰 번호 + SMS 6자리 인증)의 순수 판단.
 */

/** 한 번에 동기화할 최대 신청 내역 수 (최근 신청부터) */
export const MAX_LOOKUP_ITEMS = 5;
/** 인증번호 유효 시간 (5분) */
export const LOOKUP_CODE_TTL_MS = 5 * 60_000;
/** 인증번호 자릿수 */
export const LOOKUP_CODE_LENGTH = 6;

const WHITESPACE = /\s+/gu;
const HAS_WHITESPACE = /\s/u;
const NON_DIGIT = /\D+/gu;
const SIX_DIGITS = /^\d{6}$/u;

/** 이름 비교용: 유니코드 정규화(NFC), 모든 공백 제거, 소문자 */
export function normalizePersonName(raw: string): string {
	return raw.normalize("NFC").replaceAll(WHITESPACE, "").toLowerCase();
}

/** 인증번호 입력 정규화: 숫자만 남기고 최대 6자리 */
export function normalizeLookupCode(raw: string): string {
	return raw.replaceAll(NON_DIGIT, "").slice(0, LOOKUP_CODE_LENGTH);
}

export function isValidLookupCode(raw: string): boolean {
	return SIX_DIGITS.test(normalizeLookupCode(raw));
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
 * 짧은 글 질문이 없는 폼은 번호 일치만으로 본다.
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

export interface LookupSubmissionItem {
	editable: boolean;
	formSlug: string;
	formTitle: string;
	submissionId: string;
	submittedAt: number;
}

/** 최근 신청부터 중복 없이 최대 MAX_LOOKUP_ITEMS건만 남긴다 */
export function rankLookupSubmissions(
	items: readonly LookupSubmissionItem[],
): LookupSubmissionItem[] {
	const sorted = items.toSorted((a, b) => b.submittedAt - a.submittedAt);
	const ranked: LookupSubmissionItem[] = [];
	for (const item of sorted) {
		if (ranked.some((kept) => kept.submissionId === item.submissionId)) {
			continue;
		}
		ranked.push(item);
		if (ranked.length >= MAX_LOOKUP_ITEMS) {
			break;
		}
	}
	return ranked;
}

/** SITE_URL에서 WebOTP·iOS 자동 완성용 호스트명만 추출한다 (스킴·포트·경로 제외) */
export function extractOtpHost(siteUrl: string): string | null {
	const parsed = URL.parse(siteUrl);
	const host = parsed?.hostname.trim() ?? "";
	return host.length > 0 ? host : null;
}

/**
 * 신청 내역 확인 6자리 인증번호 문자 본문.
 * 도메인(otpHost)이 주어지면 WebOTP · iOS 자동 완성 규격에 맞춰 마지막 줄에 `@도메인 #코드`를 붙인다.
 */
export function composeLookupCodeSms(
	brand: string,
	code: string,
	otpHost?: string | null,
): string {
	const body = `[${brand}] 인증번호 [${code}] (5분 유효)`;
	const host = otpHost?.trim() ?? "";
	if (host.length === 0 || HAS_WHITESPACE.test(host)) {
		return body;
	}
	return `${body}\n\n@${host} #${code}`;
}
