/** 밖으로 내보내는 문자열에서 민감 패턴(전화번호·이메일·권한 토큰·열람 경로)을 가리는 규칙 표 */
const SCRUB_RULES: readonly (readonly [RegExp, string])[] = [
	[/\b0\d{1,2}-?\d{3,4}-?\d{4}\b/gu, "[phone]"],
	[/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gu, "[email]"],
	[/\b(?:Bearer|vapid)\s+[A-Za-z0-9._~+/=-]+/giu, "[token]"],
	[/\/r\/[A-Za-z0-9_-]+/gu, "/r/:id"],
];
const MAX_TEXT_LENGTH = 500;

/** 밖으로 내보내는 문자열 정리: 민감 패턴을 가리고 길이를 자른다 */
export function scrubText(value: string): string {
	let cleaned = value;
	for (const [pattern, replacement] of SCRUB_RULES) {
		cleaned = cleaned.replaceAll(pattern, replacement);
	}
	return cleaned.slice(0, MAX_TEXT_LENGTH);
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
