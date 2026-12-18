import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import { useSyncExternalStore } from "react";

import { browserStore, useBrowserStore } from "../../platform/ui/browser-store";
import type { BrowserStore } from "../../platform/ui/browser-store";

/**
 * 작성 중인 신청서 초안. 폼(slug)마다 localStorage 키 네 개에 동기로 둔다:
 * 답(`jwc-form-drafts:<slug>`), 건너뛴 선택 질문(`…:skipped`), 수정하기 연결(`…:edit`),
 * 아직 전송하지 않은 작성 중 입력(`…:pending`).
 * 서버 렌더와 첫 하이드레이션은 빈 초안이고, 그 뒤 저장된 값으로 바뀐다.
 */

/** 신청 내역 → 수정하기로 연 초안: 어느 신청을 고치는지와 잠긴 질문의 가린 값 */
export interface DraftEdit {
	masked: Record<string, string>;
	submissionId: string;
}

interface DraftSlot {
	answers: BrowserStore<Answers>;
	edit: BrowserStore<DraftEdit | null>;
	hasPending: {
		notify: () => void;
		read: () => boolean;
		subscribe: (listener: () => void) => () => void;
	};
	pending: BrowserStore<Answers>;
	skipped: BrowserStore<readonly string[]>;
}

const KEY_BASE = "jwc-form-drafts";
const EMPTY_ANSWERS: Answers = {};
const EMPTY_SKIPPED: readonly string[] = [];

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isTextRecord(value: unknown): value is Record<string, string> {
	return (
		isRecord(value) &&
		Object.values(value).every((item) => typeof item === "string")
	);
}

function parseAnswers(value: unknown): Answers {
	// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 초안 답은 제출 때 form-core 검증기를 다시 거친다
	return isRecord(value) ? (value as Answers) : EMPTY_ANSWERS;
}

function parseSkipped(value: unknown): readonly string[] {
	return Array.isArray(value) && value.every((item) => typeof item === "string")
		? value
		: EMPTY_SKIPPED;
}

function parseEdit(value: unknown): DraftEdit | null {
	if (!isRecord(value) || typeof value.submissionId !== "string") {
		return null;
	}
	const { masked } = value;
	return isTextRecord(masked)
		? { submissionId: value.submissionId, masked }
		: null;
}

function createHasPendingSignal(pending: BrowserStore<Answers>) {
	let current = false;
	const listeners = new Set<() => void>();
	const read = () => Object.keys(pending.read()).length > 0;
	const notify = () => {
		const next = read();
		if (next === current) {
			return;
		}
		current = next;
		for (const listener of listeners) {
			listener();
		}
	};
	const subscribe = (listener: () => void) => {
		current = read();
		listeners.add(listener);
		const unsubscribeStore = pending.subscribe(notify);
		return () => {
			listeners.delete(listener);
			unsubscribeStore();
		};
	};
	return { notify, read, subscribe };
}

const slots = new Map<string, DraftSlot>();

function slotOf(slug: string): DraftSlot {
	const known = slots.get(slug);
	if (known) {
		return known;
	}
	const key = `${KEY_BASE}:${slug}`;
	const pending = browserStore(`${key}:pending`, parseAnswers, EMPTY_ANSWERS);
	const slot: DraftSlot = {
		answers: browserStore(key, parseAnswers, EMPTY_ANSWERS),
		skipped: browserStore(`${key}:skipped`, parseSkipped, EMPTY_SKIPPED),
		edit: browserStore(`${key}:edit`, parseEdit, null),
		pending,
		hasPending: createHasPendingSignal(pending),
	};
	slots.set(slug, slot);
	return slot;
}

function isEmptyPending(value: AnswerValue | undefined): boolean {
	if (value === undefined || value === "") {
		return true;
	}
	return Array.isArray(value) && value.length === 0;
}

function writeFieldMap(
	store: BrowserStore<Answers>,
	fieldId: string,
	value: AnswerValue | undefined,
): void {
	const current = store.read();
	if (value === undefined) {
		if (!(fieldId in current)) {
			return;
		}
		const { [fieldId]: _removed, ...rest } = current;
		if (Object.keys(rest).length === 0) {
			store.remove();
		} else {
			store.write(rest);
		}
		return;
	}
	if (Object.is(current[fieldId], value)) {
		return;
	}
	store.write({ ...current, [fieldId]: value });
}

/** 답 하나를 바꾼다. undefined면 그 답을 지운다 (기존 키 순서 유지) */
export function setDraftAnswer(
	slug: string,
	fieldId: string,
	value: AnswerValue | undefined,
): void {
	const slot = slotOf(slug);
	writeFieldMap(slot.answers, fieldId, value);
	writeFieldMap(slot.pending, fieldId, undefined);
}

/** 아직 전송하지 않은 작성 중 입력값을 자동 임시저장한다 */
export function setDraftPending(
	slug: string,
	fieldId: string,
	value: AnswerValue | undefined,
): void {
	writeFieldMap(
		slotOf(slug).pending,
		fieldId,
		isEmptyPending(value) ? undefined : value,
	);
}

export function setDraftSkipped(
	slug: string,
	skippedIds: readonly string[],
): void {
	const { skipped } = slotOf(slug);
	if (skippedIds.length === 0) {
		skipped.remove();
	} else {
		skipped.write([...skippedIds]);
	}
}

/** 초안을 비운다. 수정하기 연결과 작성 중 임시 입력도 함께 지워져 다음 제출은 새 신청이 된다 */
export function clearDraft(slug: string): void {
	const slot = slotOf(slug);
	slot.answers.remove();
	slot.skipped.remove();
	slot.edit.remove();
	slot.pending.remove();
}

/**
 * 신청 내역 → 수정하기: 저장된 답(잠긴 질문 제외)으로 초안을 통째로 바꾸고 어느 신청을 고치는지 기억한다.
 * 건너뛴 질문·작성 중 임시 입력 기록은 지운다.
 */
export function seedDraft(
	slug: string,
	answers: Answers,
	edit: DraftEdit,
): void {
	const slot = slotOf(slug);
	slot.answers.write({ ...answers });
	slot.skipped.remove();
	slot.edit.write(edit);
	slot.pending.remove();
}

export function readDraft(slug: string): Answers {
	return slotOf(slug).answers.read();
}

export function readDraftEdit(slug: string): DraftEdit | null {
	return slotOf(slug).edit.read();
}

export function readDraftPending(slug: string): Answers {
	return slotOf(slug).pending.read();
}

export function useDraft(slug: string): Answers {
	return useBrowserStore(slotOf(slug).answers);
}

export function useDraftSkipped(slug: string): readonly string[] {
	return useBrowserStore(slotOf(slug).skipped);
}

/** 작성 중 임시 입력 존재 여부만 구독한다 (문자 입력마다 상위 트리가 다시 그려지지 않게 boolean 전이 시에만 알림) */
export function useHasDraftPending(slug: string): boolean {
	const signal = slotOf(slug).hasPending;
	return useSyncExternalStore(signal.subscribe, signal.read, () => false);
}

/** 이 신청서 초안이 수정하기로 열렸으면 그 연결, 아니면 null */
export function useDraftEdit(slug: string): DraftEdit | null {
	return useBrowserStore(slotOf(slug).edit);
}
