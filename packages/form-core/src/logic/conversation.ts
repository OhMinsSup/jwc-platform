import type { Answers, AnswerValue } from "../answers/value";
import { isEmptyAnswer } from "../answers/value";
import type { FormDefinition } from "../definition/definition";
import type { FieldDef } from "../definition/fields";
import { isDisplayOnly } from "../definition/fields";
import { formLayout, pageSlots } from "../definition/layout";
import type { FormLayout } from "../definition/layout";
import { resolveVisibility } from "./visibility";
import type { Visibility } from "./visibility";

/** 대화 순서에 놓인 표시 필드와 소속 페이지 정보 */
interface PlacedField {
	field: FieldDef;
	isNewPage: boolean;
	pageId: string;
	pageTitle: string;
}

export type ConversationTurn =
	| {
			kind: "statement";
			field: FieldDef;
			pageId: string;
			pageTitle: string;
			isNewPage: boolean;
	  }
	| {
			kind: "answered";
			field: FieldDef;
			value: AnswerValue | undefined;
			skipped: boolean;
			pageId: string;
			pageTitle: string;
			isNewPage: boolean;
	  };

export type ConversationStage =
	| {
			kind: "question";
			field: FieldDef;
			pageId: string;
			pageTitle: string;
			isNewPage: boolean;
			isEditing: boolean;
	  }
	| { kind: "review" };

export interface ConversationProgress {
	completed: number;
	/** 0..100 정수 백분율 */
	percent: number;
	total: number;
}

export interface ConversationState {
	/** 숨김 필드가 제거된 유효 답변 */
	answers: Answers;
	progress: ConversationProgress;
	stage: ConversationStage;
	/** 현재 활성 질문 이전까지 진행된 대화 기록 (review 단계에서는 전체) */
	transcript: readonly ConversationTurn[];
}

export interface ConversationOptions {
	/** 사용자가 이전 답변 말풍선을 눌러 수정 중인 질문 id */
	editingFieldId?: string | null;
	/** 사용자가 명시적으로 건너뛴 선택 질문 id 목록 */
	skippedIds?: ReadonlySet<string>;
}

/** 표시되는 모든 필드를 레이아웃 순서대로 수집한다 (페이지 경계 표시 포함) */
function collectVisiblePlacedFields(
	layout: FormLayout,
	visibility: Visibility,
): PlacedField[] {
	const placed: PlacedField[] = [];
	let lastPageId: string | null = null;

	for (const [pageIndex, page] of layout.pages.entries()) {
		if (visibility.pageVisible[pageIndex] !== 1) {
			continue;
		}
		const { start, end } = pageSlots(layout, pageIndex);
		for (let slot = start; slot < end; slot += 1) {
			const field = layout.fields[slot];
			if (!field || visibility.fieldVisible[slot] !== 1) {
				continue;
			}
			placed.push({
				field,
				isNewPage: lastPageId !== page.id,
				pageId: page.id,
				pageTitle: page.title,
			});
			lastPageId = page.id;
		}
	}
	return placed;
}

function isCompleted(
	field: FieldDef,
	answers: Answers,
	skippedIds: ReadonlySet<string>,
): boolean {
	if (!isEmptyAnswer(answers[field.id])) {
		return true;
	}
	return !field.required && skippedIds.has(field.id);
}

function findActiveIndex(
	placed: readonly PlacedField[],
	answers: Answers,
	options: ConversationOptions,
): number {
	const skipped = options.skippedIds ?? new Set<string>();
	if (options.editingFieldId) {
		const editingIndex = placed.findIndex(
			(item) =>
				item.field.id === options.editingFieldId && !isDisplayOnly(item.field),
		);
		if (editingIndex !== -1) {
			return editingIndex;
		}
	}
	return placed.findIndex(
		(item) =>
			!isDisplayOnly(item.field) && !isCompleted(item.field, answers, skipped),
	);
}

function buildTranscript(
	items: readonly PlacedField[],
	answers: Answers,
): ConversationTurn[] {
	return items.map((item) => {
		if (isDisplayOnly(item.field)) {
			return {
				kind: "statement",
				field: item.field,
				pageId: item.pageId,
				pageTitle: item.pageTitle,
				isNewPage: item.isNewPage,
			};
		}
		const value = answers[item.field.id];
		return {
			kind: "answered",
			field: item.field,
			value,
			skipped: isEmptyAnswer(value),
			pageId: item.pageId,
			pageTitle: item.pageTitle,
			isNewPage: item.isNewPage,
		};
	});
}

function computeProgress(
	placed: readonly PlacedField[],
	answers: Answers,
	skipped: ReadonlySet<string>,
): ConversationProgress {
	const interactive = placed.filter((item) => !isDisplayOnly(item.field));
	const total = interactive.length;
	const completed = interactive.filter((item) =>
		isCompleted(item.field, answers, skipped),
	).length;
	const percent = total === 0 ? 100 : Math.round((completed / total) * 100);
	return { completed, percent, total };
}

/**
 * 폼 정의와 현재 답변에서 에이전트 채팅 진행 상태(대화 기록·활성 질문·진행률)를 순수하게 파생한다.
 * - 조건 분기(showIf)로 새 질문이 열리면 그 첫 미응답 질문에서 자동으로 멈춘다.
 * - 안내문(statement)은 사용자 입력 없이 에이전트 말풍선으로 기록되고 다음 질문으로 이어진다.
 * - 이전 답변 수정(editingFieldId) 시 해당 질문 앞까지 기록을 보여주고, 수정 완료 후 자동으로 이어간다.
 */
export function resolveConversation(
	definition: FormDefinition,
	rawAnswers: Answers,
	options: ConversationOptions = {},
): ConversationState {
	const layout = formLayout(definition);
	const visibility = resolveVisibility(layout, rawAnswers);
	const placed = collectVisiblePlacedFields(layout, visibility);
	const skipped = options.skippedIds ?? new Set<string>();
	const activeIndex = findActiveIndex(placed, visibility.answers, options);
	const progress = computeProgress(placed, visibility.answers, skipped);

	if (activeIndex < 0) {
		return {
			answers: visibility.answers,
			progress,
			stage: { kind: "review" },
			transcript: buildTranscript(placed, visibility.answers),
		};
	}

	const active = placed[activeIndex];
	if (!active) {
		return {
			answers: visibility.answers,
			progress,
			stage: { kind: "review" },
			transcript: buildTranscript(placed, visibility.answers),
		};
	}

	return {
		answers: visibility.answers,
		progress,
		stage: {
			kind: "question",
			field: active.field,
			pageId: active.pageId,
			pageTitle: active.pageTitle,
			isNewPage: active.isNewPage,
			isEditing: options.editingFieldId === active.field.id,
		},
		transcript: buildTranscript(
			placed.slice(0, activeIndex),
			visibility.answers,
		),
	};
}
