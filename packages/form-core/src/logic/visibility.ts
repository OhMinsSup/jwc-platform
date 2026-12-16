import type { Answers } from "../answers/value";
import type { FormDefinition } from "../definition/definition";
import type { FieldDef } from "../definition/fields";
import { pageIndexOf, pageSlots } from "../definition/layout";
import type { FormLayout } from "../definition/layout";
import { evaluateCondition } from "./conditions";

/** 표시 상태. 플래그 열은 레이아웃의 슬롯·페이지 순서로 색인한다 */
export interface Visibility {
	/** 숨겨진 필드의 답변을 제거한 답변 */
	answers: Answers;
	/** 슬롯마다 1 = 표시 */
	fieldVisible: Uint8Array;
	/** 페이지 순서마다 1 = 표시 */
	pageVisible: Uint8Array;
}

/**
 * 표시 상태를 슬롯 순서로 한 번 훑어 계산한다.
 * 조건은 앞쪽 필드만 참조하므로(정의 무결성 규칙) 숨김이 연쇄되어도 단일 패스로 충분하다.
 */
export function resolveVisibility(
	layout: FormLayout,
	rawAnswers: Answers,
): Visibility {
	const answers: Answers = {};
	const fieldVisible = new Uint8Array(layout.fields.length);
	const pageVisible = new Uint8Array(layout.pages.length);
	for (const [pageIndex, page] of layout.pages.entries()) {
		if (page.showIf && !evaluateCondition(page.showIf, answers)) {
			continue;
		}
		pageVisible[pageIndex] = 1;
		const { start, end } = pageSlots(layout, pageIndex);
		for (let slot = start; slot < end; slot += 1) {
			const field = layout.fields[slot];
			if (
				!field ||
				(field.showIf && !evaluateCondition(field.showIf, answers))
			) {
				continue;
			}
			fieldVisible[slot] = 1;
			const value = rawAnswers[field.id];
			if (value !== undefined) {
				answers[field.id] = value;
			}
		}
	}
	return { answers, fieldVisible, pageVisible };
}

/** 표시되는 필드 (슬롯 순서). pageIndex를 주면 그 페이지만 */
export function visibleFields(
	layout: FormLayout,
	visibility: Visibility,
	pageIndex?: number,
): FieldDef[] {
	const { start, end } =
		pageIndex === undefined
			? { start: 0, end: layout.fields.length }
			: pageSlots(layout, pageIndex);
	const fields: FieldDef[] = [];
	for (let slot = start; slot < end; slot += 1) {
		const field = layout.fields[slot];
		if (field && visibility.fieldVisible[slot] === 1) {
			fields.push(field);
		}
	}
	return fields;
}

export type PageStep = { kind: "page"; pageId: string } | { kind: "review" };

/** 현재 페이지 다음 단계. 마지막 표시 페이지 다음은 확인(review) 단계. */
export function nextStep(
	layout: FormLayout,
	visibility: Visibility,
	currentPageId: string,
): PageStep {
	const { pageVisible } = visibility;
	for (
		let index = pageIndexOf(layout, currentPageId) + 1;
		index < pageVisible.length;
		index += 1
	) {
		const page = layout.pages[index];
		if (page && pageVisible[index] === 1) {
			return { kind: "page", pageId: page.id };
		}
	}
	return { kind: "review" };
}

/** 이전 페이지. 첫 표시 페이지(또는 숨겨진 페이지)면 null */
export function previousPageId(
	layout: FormLayout,
	visibility: Visibility,
	current: PageStep,
): string | null {
	const { pageVisible } = visibility;
	const from =
		current.kind === "review"
			? pageVisible.length
			: pageIndexOf(layout, current.pageId);
	if (current.kind === "page" && pageVisible[from] !== 1) {
		return null;
	}
	for (let index = from - 1; index >= 0; index -= 1) {
		if (pageVisible[index] === 1) {
			return layout.pages[index]?.id ?? null;
		}
	}
	return null;
}

export function firstPageId(definition: FormDefinition): string {
	const first =
		definition.pages.find((page) => !page.showIf) ?? definition.pages[0];
	if (!first) {
		throw new Error("폼 정의에 페이지가 없습니다");
	}
	return first.id;
}
