import type { FieldDef, FieldType } from "./fields";

/**
 * 식별·연락처·회비·진입 기준 질문의 단일 규칙.
 * form-core 무결성 검사와 관리자 편집기 후보 목록이 같은 표와 판정 함수를 쓴다.
 */
export const ANCHOR_ALLOWED_TYPES = {
	identity: ["phone", "email", "short_text"],
	contact: ["phone"],
	payment: ["single_choice"],
	entry: ["boolean"],
} as const satisfies Record<string, readonly FieldType[]>;

export type AnchorRole = keyof typeof ANCHOR_ALLOWED_TYPES;

/** 기준 질문이 조건 없이 항상 표시되는 필수 질문인지 판정한다 (불가 시 사유 반환) */
export function anchorIneligibilityReason(
	field: Pick<FieldDef, "required" | "showIf">,
	pageHasCondition: boolean,
): string | undefined {
	if (!field.required) {
		return "필수 질문이어야 합니다";
	}
	if (field.showIf || pageHasCondition) {
		return "표시 조건이 없어야 합니다";
	}
	return undefined;
}
