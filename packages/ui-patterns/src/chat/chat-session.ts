import { validateField } from "@jwc/form-core/answers/validate";
import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import { isEmptyAnswer } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import type { FormLayout } from "@jwc/form-core/definition/layout";
import { useMemo, useState } from "react";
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

function editingState(fieldId: string, fieldError?: string): EditState {
	return {
		editingFieldId: fieldId,
		error: fieldError ?? null,
		interacted: true,
	};
}

export interface ChatSkippedBinding {
	onChange: (next: readonly string[]) => void;
	value: readonly string[];
}

export interface ChatPendingBinding {
	hasValue?: boolean;
	onChange: (fieldId: string, value: AnswerValue | undefined) => void;
	value: Answers;
}

export interface ChatSessionHooks {
	onCommitted?: (field: FieldDef, skipped: boolean) => void;
	onEdited?: (fieldId: string) => void;
}

/**
 * 입력 중인 질문의 로컬 편집 상태.
 * 사용자가 아직 편집하지 않았으면 외부 initialValue(하이드레이션 복원 포함)를 그대로 따르고,
 * 한 번 편집한 뒤에는 로컬 값(빈 문자열·undefined 포함)이 우선한다.
 */
export function useDraftAnswer(
	initialValue: AnswerValue | undefined,
	error: string | null,
	onClearError: () => void,
	onDraftChange?: (next: AnswerValue | undefined) => void,
) {
	const [edited, setEdited] = useState<{
		value: AnswerValue | undefined;
	} | null>(null);
	const value = edited ? edited.value : initialValue;
	const update = (next: AnswerValue | undefined) => {
		setEdited({ value: next });
		onDraftChange?.(next);
		if (error) {
			onClearError();
		}
	};
	return [value, update] as const;
}

function useSkippedBinding(binding?: ChatSkippedBinding) {
	const [local, setLocal] = useState<ReadonlySet<string>>(() => new Set());
	const bound = binding?.value;
	const boundSet = useMemo(() => (bound ? new Set(bound) : null), [bound]);
	const current = boundSet ?? local;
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
	layout: FormLayout;
	onCommitted?: (field: FieldDef, skipped: boolean) => void;
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void;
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
	const res = validateField(
		ctx.layout,
		{ ...ctx.answers, [field.id]: candidate },
		field.id,
	);
	if (!res.ok) {
		const msg = res.errors[field.id] ?? "올바른 값을 입력해 주세요";
		ctx.setEdit((prev) => ({ ...prev, error: msg }));
		return;
	}
	const normalized = res.answers[field.id];
	const wasSkipped = !field.required && isEmptyAnswer(normalized);
	ctx.onSetAnswer(field.id, normalized);
	ctx.updateSkipped((prev) => updateSkippedOnCommit(prev, field, normalized));
	ctx.setEdit(INTERACTED_IDLE);
	ctx.onCommitted?.(field, wasSkipped);
}

/** 에이전트 채팅의 답변 확정·건너뛰기·이전 답변 수정 상태를 관리한다 (저장소 독립) */
export function useChatSession(
	layout: FormLayout,
	answers: Answers,
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void,
	skippedBinding?: ChatSkippedBinding,
	hooks?: ChatSessionHooks,
) {
	const skipped = useSkippedBinding(skippedBinding);
	const [edit, setEdit] = useState<EditState>(INITIAL_EDIT);
	const [resetVersion, setResetVersion] = useState(0);
	const ctx: CommitContext = {
		answers,
		layout,
		onCommitted: hooks?.onCommitted,
		onSetAnswer,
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
		skipField: (field: FieldDef) => {
			onSetAnswer(field.id, undefined);
			skipped.update((prev) => addSkipped(prev, field.id));
			setEdit(INTERACTED_IDLE);
			hooks?.onCommitted?.(field, true);
		},
		startEdit: (fieldId: string, fieldError?: string) => {
			if (!fieldError) {
				hooks?.onEdited?.(fieldId);
			}
			setEdit(editingState(fieldId, fieldError));
		},
		cancelEdit: () => setEdit(INTERACTED_IDLE),
		resetSession: (onReset?: () => void) => {
			onReset?.();
			skipped.update(() => new Set());
			setEdit(INITIAL_EDIT);
			setResetVersion((version) => version + 1);
		},
	};
}
