/** 전화번호처럼 보이는 숫자열 (오류 문장 등에 섞여 들어온 경우를 위한 안전망) */
const PHONE_LIKE = /\b0\d{1,2}-?\d{3,4}-?\d{4}\b/gu;
const MAX_TEXT_LENGTH = 500;

/** 밖으로 내보내는 문자열 정리: 전화번호 형태를 가리고 길이를 자른다 */
export function scrubText(value: string): string {
	return value.replaceAll(PHONE_LIKE, "[phone]").slice(0, MAX_TEXT_LENGTH);
}

/**
 * 허용 목록에 있는 키만 남기고 문자열 값은 scrubText로 정리한다.
 * 로그·분석으로 내보내기 전 마지막 관문 (타입을 우회한 호출에 대한 런타임 방어).
 */
export function pickAllowed<V>(
	allowed: readonly string[],
	given: Partial<Record<string, V>>,
): Record<string, V | string> {
	const result: Record<string, V | string> = {};
	for (const key of allowed) {
		const value = given[key];
		if (value !== undefined) {
			result[key] = typeof value === "string" ? scrubText(value) : value;
		}
	}
	return result;
}
