import type { Answers } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { isDisplayOnly } from "@jwc/form-core/definition/fields";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { formatFieldValue } from "@jwc/form-core/field-types/values";

import { maskPhone } from "./submission-view";

/**
 * 신청 내역 → 수정하기에서 잠그는 질문 (순수 함수, 클라이언트·서버 공용).
 * 식별 질문과 답이 저장된 전화번호 질문은 링크만 가진 사람에게 원본을 주지 않고,
 * 다시 낼 때는 서버가 저장된 값을 그대로 쓴다 (식별값이 같아야 같은 신청을 덮어쓴다).
 * 답이 없던 전화번호 질문은 지킬 원본이 없어 수정하면서 새로 답할 수 있다.
 */

const LOCKED_NOTE = "수정할 때는 바꿀 수 없어요";

/** stored는 저장된 답이나 그 가린 값. 어느 쪽이든 답이 있는 질문만 담는다 */
function isLocked(
	definition: FormDefinition,
	field: FieldDef,
	stored: Readonly<Record<string, unknown>>,
): boolean {
	if (isDisplayOnly(field)) {
		return false;
	}
	return (
		field.id === definition.identity.fieldId ||
		(field.type === "phone" && (stored[field.id] ?? null) !== null)
	);
}

export function lockedFieldIds(
	definition: FormDefinition,
	stored: Readonly<Record<string, unknown>>,
): string[] {
	return definition.fields
		.filter((field) => isLocked(definition, field, stored))
		.map((field) => field.id);
}

/** 전화번호는 가운데를, 그 밖의 식별값은 첫 글자만 남기고 가린다 */
function maskedText(field: FieldDef, text: string): string {
	if (field.type === "phone") {
		return maskPhone(text);
	}
	const [first = ""] = text;
	return `${first}${"*".repeat(Math.max(text.length - 1, 1))}`;
}

export interface EditDraft {
	/** 잠긴 질문을 뺀 답 (신청서 초안으로 채운다) */
	answers: Answers;
	/** 잠긴 질문 id → 가린 표시 값 */
	masked: Record<string, string>;
}

export function splitEditDraft(
	definition: FormDefinition,
	stored: Answers,
): EditDraft {
	const locked = new Set(lockedFieldIds(definition, stored));
	const answers: Answers = Object.fromEntries(
		Object.entries(stored).filter(([id]) => !locked.has(id)),
	);
	const masked: Record<string, string> = {};
	for (const field of definition.fields) {
		const value = stored[field.id];
		if (locked.has(field.id) && value !== undefined && value !== null) {
			masked[field.id] = maskedText(field, formatFieldValue(field, value));
		}
	}
	return { answers, masked };
}

/** 잠긴 질문을 같은 id의 안내문으로 바꾼 정의: 입력·검증 없이 가린 값만 보여 준다 */
export function lockedEditDefinition(
	definition: FormDefinition,
	masked: Readonly<Record<string, string>>,
): FormDefinition {
	return {
		...definition,
		fields: definition.fields.map((field): FieldDef => {
			if (!isLocked(definition, field, masked)) {
				return field;
			}
			const shown = masked[field.id];
			return {
				id: field.id,
				type: "statement",
				label: field.label,
				description: shown ? `${shown} · ${LOCKED_NOTE}` : LOCKED_NOTE,
				required: false,
				...(field.showIf ? { showIf: field.showIf } : {}),
			};
		}),
	};
}

/** 수정 제출: 잠긴 질문은 보낸 값을 버리고 저장된 값을 쓴다 */
export function withLockedAnswers(
	definition: FormDefinition,
	raw: Readonly<Record<string, unknown>>,
	stored: Answers,
): Record<string, unknown> {
	const locked = lockedFieldIds(definition, stored);
	const kept = Object.entries(raw).filter(([id]) => !locked.includes(id));
	const restored = locked.flatMap((id) =>
		stored[id] === undefined ? [] : [[id, stored[id]] as const],
	);
	return Object.fromEntries([...kept, ...restored]);
}
