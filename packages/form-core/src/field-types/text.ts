import {
	AsYouType,
	parsePhoneNumberFromString,
} from "libphonenumber-js/mobile";
import { z } from "zod";

import type { FieldOf } from "../definition/fields";
import type { FieldTypeSpec } from "./spec";

const KR_COUNTRY = "KR" as const;
const KR_COUNTRY_PREFIX = "82";
const KR_010_STRICT = /^010[1-9]\d{7}$/u;
const KR_LEGACY_MOBILE = /^01[16789][1-9]\d{6,7}$/u;
const KR_VALID_PREFIX = /^(?:0|01|01[016789](?:[1-9]\d{0,7})?)$/u;
const MAX_KR_MOBILE_DIGITS = 11;
const NON_DIGIT = /\D/gu;
const PHONE_ERROR = "올바른 휴대전화 번호를 입력해주세요 (예: 010-1234-5678)";

/** "+82 10-1234-5678", "010.1234.5678" → "01012345678" */
export function normalizePhone(raw: string): string {
	const parsed = parsePhoneNumberFromString(raw, KR_COUNTRY);
	if (parsed?.isValid()) {
		return parsed.formatNational().replaceAll(NON_DIGIT, "");
	}
	const digits = raw.replaceAll(NON_DIGIT, "");
	if (digits.startsWith(KR_COUNTRY_PREFIX) && digits.length >= 11) {
		return `0${digits.slice(KR_COUNTRY_PREFIX.length)}`;
	}
	return digits;
}

/**
 * Google libphonenumber(AsYouType "KR") 기반 실시간 전화번호 입력 포맷터.
 * - 입력 중에도 "010" → "010-1" → "010-1234" → "010-1234-5" → "010-1234-5678" 형태로 하이픈을 넣는다.
 * - 010 번호는 항상 11자리(3-4-4)이므로 10자리 입력 시 "010-123-4567"로 튀지 않고 "010-1234-567"을 유지한다.
 */
export function formatPhoneInput(raw: string): string {
	const digits = normalizePhone(raw).slice(0, MAX_KR_MOBILE_DIGITS);
	if (digits === "") {
		return "";
	}
	if (digits.startsWith("010") && digits.length === 10) {
		return `${digits.slice(0, 3)}-${digits.slice(3, 7)}-${digits.slice(7)}`;
	}
	return new AsYouType(KR_COUNTRY).input(digits);
}

/** 저장된 번호 또는 입력 문자열을 한국 표준 하이픈 형식("010-0000-0000")으로 표시한다 */
export function formatPhone(raw: string): string {
	const normalized = normalizePhone(raw);
	const parsed = parsePhoneNumberFromString(normalized, KR_COUNTRY);
	if (parsed?.isValid()) {
		return parsed.formatNational();
	}
	return formatPhoneInput(normalized);
}

/**
 * Google libphonenumber + 한국 전기통신번호 기준 휴대전화 유효성 검사.
 * - 010은 반드시 11자리이며 국번 첫 자리는 1~9여야 한다(10자리 010 · 010-0xxx 거절).
 * - 011/016/017/018/019는 10~11자리이며 국번 첫 자리는 1~9여야 한다.
 */
export function isValidPhone(raw: string): boolean {
	const normalized = normalizePhone(raw);
	if (!(KR_010_STRICT.test(normalized) || KR_LEGACY_MOBILE.test(normalized))) {
		return false;
	}
	const parsed = parsePhoneNumberFromString(normalized, KR_COUNTRY);
	return Boolean(parsed?.isValid() && parsed.getType() === "MOBILE");
}

/**
 * 입력 도중 즉시 검사: 유효한 휴대전화 접두사("0", "01", "010-1234" 등)는 통과시키고,
 * "02-", "999", "010-0"처럼 애초에 휴대전화가 될 수 없는 입력은 즉시 오류 메시지를 돌려준다.
 */
export function validatePhoneDraft(raw: string): string | null {
	const normalized = normalizePhone(raw);
	if (normalized === "") {
		return null;
	}
	if (normalized.length > MAX_KR_MOBILE_DIGITS) {
		return PHONE_ERROR;
	}
	if (normalized.startsWith("010") && normalized.length === 11) {
		return isValidPhone(normalized) ? null : PHONE_ERROR;
	}
	return KR_VALID_PREFIX.test(normalized) ? null : PHONE_ERROR;
}

const asText = (_field: unknown, value: unknown) => String(value);
const trimmed = (_field: unknown, text: string) => text.trim();

export const shortTextSpec: FieldTypeSpec<FieldOf<"short_text">> = {
	valueSchema: (field) =>
		z
			.string("텍스트를 입력해주세요")
			.trim()
			.min(field.minLength ?? 1, `${field.minLength ?? 1}자 이상 입력해주세요`)
			.max(field.maxLength, `${field.maxLength}자 이내로 입력해주세요`),
	format: asText,
	fromText: trimmed,
	sheet: { value: "text" },
};

export const longTextSpec: FieldTypeSpec<FieldOf<"long_text">> = {
	valueSchema: (field) =>
		z
			.string("텍스트를 입력해주세요")
			.trim()
			.max(field.maxLength, `${field.maxLength}자 이내로 입력해주세요`),
	format: asText,
	fromText: trimmed,
	sheet: { value: "text" },
};

export const emailSpec: FieldTypeSpec<FieldOf<"email">> = {
	valueSchema: () =>
		z
			.string()
			.trim()
			.toLowerCase()
			.pipe(z.email("올바른 이메일 주소를 입력해주세요")),
	format: asText,
	fromText: trimmed,
	sheet: { value: "text" },
};

export const phoneSpec: FieldTypeSpec<FieldOf<"phone">> = {
	valueSchema: () =>
		z
			.string("전화번호를 입력해주세요")
			.transform(normalizePhone)
			.refine(isValidPhone, PHONE_ERROR),
	format: (_field, value) => formatPhone(String(value)),
	fromText: trimmed,
	sheet: { value: "text" },
};
