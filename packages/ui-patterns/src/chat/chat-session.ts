import { validateField } from "@jwc/form-core/answers/validate";
import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { isDisplayOnly } from "@jwc/form-core/definition/fields";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { useState } from "react";

export function defaultWelcome(definition: FormDefinition): string {
	return (
		definition.presentation?.welcomeMessage ??
		definition.description ??
		`안녕하세요! ${definition.title} 신청을 도와드릴게요. 한 가지씩 편하게 답해 주세요.`
	);
}

export function firstEditableFieldOfPage(
	definition: FormDefinition,
	pageId: string,
): string | null {
	const page = definition.pages.find((item) => item.id === pageId);
	if (!page) {
		return null;
	}
	const byId = new Map(definition.fields.map((field) => [field.id, field]));
	for (const id of page.fieldIds) {
		const field = byId.get(id);
		if (field && !isDisplayOnly(field)) {
			return id;
		}
	}
	return null;
}

interface EditState {
	editingFieldId: string | null;
	error: string | null;
	interacted: boolean;
}

const INITIAL_EDIT: EditState = {
	editingFieldId: null,
	error: null,
	interacted: false,
};
const INTERACTED_IDLE: EditState = {
	editingFieldId: null,
	error: null,
	interacted: true,
};

function removeSkipped(
	prev: ReadonlySet<string>,
	fieldId: string,
): ReadonlySet<string> {
	if (!prev.has(fieldId)) {
		return prev;
	}
	const next = new Set(prev);
	next.delete(fieldId);
	return next;
}

function addSkipped(
	prev: ReadonlySet<string>,
	fieldId: string,
): ReadonlySet<string> {
	return new Set([...prev, fieldId]);
}

function runImmediately(action: () => void) {
	action();
}

function editingState(fieldId: string, fieldError?: string): EditState {
	return {
		editingFieldId: fieldId,
		error: fieldError ?? null,
		interacted: true,
	};
}

function checkCandidate(
	definition: FormDefinition,
	answers: Answers,
	field: FieldDef,
	candidate: AnswerValue | undefined,
) {
	return validateField(
		definition,
		{ ...answers, [field.id]: candidate },
		field.id,
	);
}

/** 에이전트 채팅의 답변 확정·건너뛰기·이전 답변 수정 상태를 관리한다 (저장소 독립) */
export function useChatSession(
	definition: FormDefinition,
	answers: Answers,
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void,
	runTransition: (action: () => void) => void = runImmediately,
) {
	const [skippedIds, setSkippedIds] = useState<ReadonlySet<string>>(
		() => new Set(),
	);
	const [edit, setEdit] = useState<EditState>(INITIAL_EDIT);
	const commitAnswer = (
		field: FieldDef,
		candidate: AnswerValue | undefined,
	) => {
		const res = checkCandidate(definition, answers, field, candidate);
		if (!res.ok) {
			const msg = res.errors[field.id] ?? "올바른 값을 입력해 주세요";
			setEdit((prev) => ({ ...prev, error: msg }));
			return;
		}
		runTransition(() => {
			onSetAnswer(field.id, res.answers[field.id]);
			setSkippedIds((prev) => removeSkipped(prev, field.id));
			setEdit(INTERACTED_IDLE);
		});
	};
	return {
		skippedIds,
		editingFieldId: edit.editingFieldId,
		error: edit.error,
		hasInteracted: edit.interacted,
		clearError: () => setEdit((prev) => ({ ...prev, error: null })),
		commitAnswer,
		skipField: (field: FieldDef) =>
			runTransition(() => {
				onSetAnswer(field.id, undefined);
				setSkippedIds((prev) => addSkipped(prev, field.id));
				setEdit(INTERACTED_IDLE);
			}),
		startEdit: (fieldId: string, fieldError?: string) =>
			runTransition(() => setEdit(editingState(fieldId, fieldError))),
		cancelEdit: () => runTransition(() => setEdit(INTERACTED_IDLE)),
		resetSession: (onReset?: () => void) =>
			runTransition(() => {
				onReset?.();
				setSkippedIds(new Set());
				setEdit(INITIAL_EDIT);
			}),
	};
}
