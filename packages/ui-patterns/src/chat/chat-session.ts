import { validateField } from "@jwc/form-core/answers/validate";
import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import { isEmptyAnswer } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { useState } from "react";
import type { Dispatch, SetStateAction } from "react";

export function defaultWelcome(definition: FormDefinition): string {
	return (
		definition.presentation?.welcomeMessage ??
		definition.description ??
		`안녕하세요! ${definition.title} 신청을 도와드릴게요. 한 가지씩 편하게 답해 주세요.`
	);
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
	if (prev.has(fieldId)) {
		return prev;
	}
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

export interface ChatSkippedBinding {
	onChange: (next: readonly string[]) => void;
	value: readonly string[];
}

function useSkippedBinding(binding?: ChatSkippedBinding) {
	const [local, setLocal] = useState<ReadonlySet<string>>(() => new Set());
	const current = binding ? new Set(binding.value) : local;
	const update = (
		updater: (prev: ReadonlySet<string>) => ReadonlySet<string>,
	) => {
		if (binding) {
			const next = updater(new Set(binding.value));
			binding.onChange([...next]);
			return;
		}
		setLocal(updater);
	};
	return { current, update };
}

function updateSkippedOnCommit(
	prev: ReadonlySet<string>,
	field: FieldDef,
	normalized: AnswerValue | undefined,
): ReadonlySet<string> {
	return !field.required && isEmptyAnswer(normalized)
		? addSkipped(prev, field.id)
		: removeSkipped(prev, field.id);
}

interface CommitContext {
	answers: Answers;
	definition: FormDefinition;
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void;
	runTransition: (action: () => void) => void;
	setEdit: Dispatch<SetStateAction<EditState>>;
	updateSkipped: (
		updater: (prev: ReadonlySet<string>) => ReadonlySet<string>,
	) => void;
}

function commitCandidate(
	ctx: CommitContext,
	field: FieldDef,
	candidate: AnswerValue | undefined,
) {
	const res = checkCandidate(ctx.definition, ctx.answers, field, candidate);
	if (!res.ok) {
		const msg = res.errors[field.id] ?? "올바른 값을 입력해 주세요";
		ctx.setEdit((prev) => ({ ...prev, error: msg }));
		return;
	}
	const normalized = res.answers[field.id];
	ctx.runTransition(() => {
		ctx.onSetAnswer(field.id, normalized);
		ctx.updateSkipped((prev) => updateSkippedOnCommit(prev, field, normalized));
		ctx.setEdit(INTERACTED_IDLE);
	});
}

/** 에이전트 채팅의 답변 확정·건너뛰기·이전 답변 수정 상태를 관리한다 (저장소 독립) */
export function useChatSession(
	definition: FormDefinition,
	answers: Answers,
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void,
	runTransition: (action: () => void) => void = runImmediately,
	skippedBinding?: ChatSkippedBinding,
) {
	const skipped = useSkippedBinding(skippedBinding);
	const [edit, setEdit] = useState<EditState>(INITIAL_EDIT);
	const [resetVersion, setResetVersion] = useState(0);
	const ctx: CommitContext = {
		answers,
		definition,
		onSetAnswer,
		runTransition,
		setEdit,
		updateSkipped: skipped.update,
	};
	return {
		skippedIds: skipped.current,
		editingFieldId: edit.editingFieldId,
		error: edit.error,
		hasInteracted: edit.interacted,
		resetVersion,
		clearError: () => setEdit((prev) => ({ ...prev, error: null })),
		commitAnswer: (field: FieldDef, candidate: AnswerValue | undefined) =>
			commitCandidate(ctx, field, candidate),
		skipField: (field: FieldDef) =>
			runTransition(() => {
				onSetAnswer(field.id, undefined);
				skipped.update((prev) => addSkipped(prev, field.id));
				setEdit(INTERACTED_IDLE);
			}),
		startEdit: (fieldId: string, fieldError?: string) =>
			runTransition(() => setEdit(editingState(fieldId, fieldError))),
		cancelEdit: () => runTransition(() => setEdit(INTERACTED_IDLE)),
		resetSession: (onReset?: () => void) =>
			runTransition(() => {
				onReset?.();
				skipped.update(() => new Set());
				setEdit(INITIAL_EDIT);
				setResetVersion((version) => version + 1);
			}),
	};
}
