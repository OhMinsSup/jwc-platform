import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import { createStore, useSelector } from "@tanstack/react-store";
import { useEffect } from "react";
import { createStorage } from "unstorage";
import type { Storage } from "unstorage";
import localStorageDriver from "unstorage/drivers/localstorage";

const STORAGE_BASE = "jwc-form-drafts";
const EMPTY: Answers = {};
const EMPTY_SKIPPED: readonly string[] = [];

interface DraftState {
	drafts: Record<string, Answers>;
	skipped: Record<string, readonly string[]>;
}

function skippedStorageKey(slug: string): string {
	return `${slug}:skipped`;
}

function isStringArray(value: unknown): value is string[] {
	return (
		Array.isArray(value) && value.every((item) => typeof item === "string")
	);
}

/** 답 하나를 바꾼 새 Answers. undefined면 그 답을 지운다 (기존 키 순서 유지) */
function withAnswer(
	answers: Answers | undefined,
	fieldId: string,
	value: AnswerValue | undefined,
): Answers {
	if (value === undefined) {
		const { [fieldId]: _removed, ...rest } = answers ?? {};
		return rest;
	}
	return { ...answers, [fieldId]: value };
}

function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

let cachedStorage: Storage | null = null;
let storageUnavailable = false;

function getDraftStorage(): Storage | null {
	if (storageUnavailable || typeof window === "undefined") {
		return null;
	}
	if (cachedStorage) {
		return cachedStorage;
	}
	try {
		cachedStorage = createStorage({
			driver: localStorageDriver({ base: STORAGE_BASE, window }),
		});
		return cachedStorage;
	} catch {
		// 프라이빗 모드·저장소 제한 환경에서는 메모리 상태만 유지한다
		storageUnavailable = true;
		return null;
	}
}

const hydratedSlugs = new Set<string>();
const dirtySlugs = new Set<string>();

/**
 * 작성 중인 답변 TanStack Store. 폼(slug)별 Answers 하나만 둔다.
 * SSR과 첫 클라이언트 렌더가 일치하도록 빈 상태로 시작하고,
 * 마운트 후 unstorage(localStorageDriver)에서 해당 폼 초안을 복원한다.
 */
export const draftStore = createStore<DraftState>({
	drafts: {},
	skipped: {},
});

async function writeSlug(slug: string, answers: Answers): Promise<void> {
	const storage = getDraftStorage();
	if (!storage) {
		return;
	}
	try {
		await (Object.keys(answers).length === 0
			? storage.removeItem(slug)
			: storage.setItem(slug, answers));
	} catch {
		// 용량 초과·제한 환경에서는 메모리 상태만 유지한다
	}
}

async function writeSkipped(
	slug: string,
	skippedIds: readonly string[],
): Promise<void> {
	const storage = getDraftStorage();
	if (!storage) {
		return;
	}
	const key = skippedStorageKey(slug);
	try {
		await (skippedIds.length === 0
			? storage.removeItem(key)
			: storage.setItem(key, [...skippedIds]));
	} catch {
		// 용량 초과·제한 환경에서는 메모리 상태만 유지한다
	}
}

async function removeSlug(slug: string): Promise<void> {
	const storage = getDraftStorage();
	if (!storage) {
		return;
	}
	try {
		await Promise.all([
			storage.removeItem(slug),
			storage.removeItem(skippedStorageKey(slug)),
		]);
	} catch {
		// 저장소 제한 환경에서는 메모리 초기화만 유지한다
	}
}

async function hydrateSlug(slug: string): Promise<void> {
	if (hydratedSlugs.has(slug) || dirtySlugs.has(slug)) {
		return;
	}
	const storage = getDraftStorage();
	if (!storage) {
		return;
	}
	hydratedSlugs.add(slug);
	try {
		const [stored, storedSkipped] = await Promise.all([
			storage.getItem<unknown>(slug),
			storage.getItem<unknown>(skippedStorageKey(slug)),
		]);
		if (dirtySlugs.has(slug)) {
			return;
		}
		// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- localStorage 초안은 form-core 검증기를 다시 거친다
		const answers = isRecord(stored) ? (stored as Answers) : null;
		const skipped = isStringArray(storedSkipped) ? storedSkipped : null;
		if (!(answers || skipped)) {
			return;
		}
		draftStore.setState((state) => ({
			drafts: answers ? { ...state.drafts, [slug]: answers } : state.drafts,
			skipped: skipped ? { ...state.skipped, [slug]: skipped } : state.skipped,
		}));
	} catch {
		// 손상된 로컬 데이터는 빈 초안으로 복구한다
	}
}

export function setDraftAnswer(
	slug: string,
	fieldId: string,
	value: AnswerValue | undefined,
): void {
	dirtySlugs.add(slug);
	let next: Answers = EMPTY;
	draftStore.setState((state) => {
		next = withAnswer(state.drafts[slug], fieldId, value);
		return { ...state, drafts: { ...state.drafts, [slug]: next } };
	});
	void writeSlug(slug, next);
}

export function setDraftSkipped(
	slug: string,
	skippedIds: readonly string[],
): void {
	dirtySlugs.add(slug);
	const next = [...skippedIds];
	draftStore.setState((state) => ({
		...state,
		skipped: { ...state.skipped, [slug]: next },
	}));
	void writeSkipped(slug, next);
}

export function clearDraft(slug: string): void {
	dirtySlugs.add(slug);
	draftStore.setState((state) => {
		const { [slug]: _removedDraft, ...drafts } = state.drafts;
		const { [slug]: _removedSkipped, ...skipped } = state.skipped;
		return { drafts, skipped };
	});
	void removeSlug(slug);
}

export function useDraft(slug: string): Answers {
	useEffect(() => {
		void hydrateSlug(slug);
	}, [slug]);
	return useSelector(draftStore, (state) => state.drafts[slug] ?? EMPTY);
}

export function useDraftSkipped(slug: string): readonly string[] {
	useEffect(() => {
		void hydrateSlug(slug);
	}, [slug]);
	return useSelector(
		draftStore,
		(state) => state.skipped[slug] ?? EMPTY_SKIPPED,
	);
}
