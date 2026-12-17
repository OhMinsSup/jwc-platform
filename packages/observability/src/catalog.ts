import { pickAllowed } from "@jwc/common/allow-list";

/**
 * 이벤트 카탈로그 (데이터). 앱이 이벤트마다 남길 수 있는 필드를 선언하고, 로그/분석은 선언된 필드만 내보낸다(허용 목록).
 * 필드 값은 원시값만. 개인정보(답변, 이름, 전화번호, 문자 본문, 토큰)는 필드로 두지 않는다.
 */

export interface EventSpec {
	/** 제품 분석 이벤트로도 보낸다 (이름의 "."은 "_"로 바뀐다) */
	analytics?: boolean;
	fields: readonly string[];
}

export type EventCatalog = Record<string, EventSpec>;

export type FieldValue = string | number | boolean | null;

/** 이벤트에 선언된 필드만 받는 타입 (모두 선택) */
export type EventFields<C extends EventCatalog, E extends keyof C> = Partial<
	Record<C[E]["fields"][number], FieldValue>
>;

/** 선언된 필드만 남기고 문자열 값을 정리한다 */
export function allowedFields<C extends EventCatalog, E extends keyof C>(
	catalog: C,
	event: E,
	fields: EventFields<C, E>,
): Record<string, FieldValue> {
	const given: Partial<Record<string, FieldValue>> = fields;
	return pickAllowed(catalog[event]?.fields ?? [], given);
}
