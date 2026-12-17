import type { Answers, AnswerValue } from "../answers/value";
import type { FieldDef } from "../definition/fields";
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
 * 조건은 앞쪽 필드만 참조하므로(정의 무결성 규칙) 숨김이 연쇄되어도 단일 패스로 충분하고,
 * 슬롯 end 앞까지만 알면 되는 호출(필드 하나 검사)은 그 자리에서 멈춘다.
 */
export function resolveVisibility(
	layout: FormLayout,
	rawAnswers: Answers,
	end: number = layout.fields.length,
): Visibility {
	const scan: VisibilityScan = {
		answers: {},
		fieldVisible: new Uint8Array(layout.fields.length),
		layout,
		rawAnswers,
		values: [],
	};
	const pageVisible = new Uint8Array(layout.pages.length);
	for (let page = 0; page < layout.pages.length; page += 1) {
		const pageStart = layout.pageStart[page] ?? 0;
		if (pageStart >= end && page > 0) {
			break;
		}
		const pageShow = layout.pageShow[page];
		if (pageShow && !evaluateCondition(pageShow, scan.values)) {
			continue;
		}
		pageVisible[page] = 1;
		scanSlots(scan, pageStart, Math.min(layout.pageStart[page + 1] ?? 0, end));
	}
	return {
		answers: scan.answers,
		fieldVisible: scan.fieldVisible,
		pageVisible,
	};
}

interface VisibilityScan {
	answers: Answers;
	fieldVisible: Uint8Array;
	layout: FormLayout;
	rawAnswers: Answers;
	values: (AnswerValue | undefined)[];
}

function scanSlots(scan: VisibilityScan, from: number, to: number): void {
	for (let slot = from; slot < to; slot += 1) {
		const field = scan.layout.fields[slot];
		const show = scan.layout.fieldShow[slot];
		if (!field || (show && !evaluateCondition(show, scan.values))) {
			continue;
		}
		scan.fieldVisible[slot] = 1;
		const value = scan.rawAnswers[field.id];
		if (value !== undefined) {
			scan.values[slot] = value;
			scan.answers[field.id] = value;
		}
	}
}

/** 표시되는 필드 (슬롯 순서). pageIndex를 주면 그 페이지만 */
export function visibleFields(
	layout: FormLayout,
	visibility: Visibility,
	pageIndex?: number,
): FieldDef[] {
	const start =
		pageIndex === undefined ? 0 : (layout.pageStart[pageIndex] ?? 0);
	const end =
		pageIndex === undefined
			? layout.fields.length
			: (layout.pageStart[pageIndex + 1] ?? 0);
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

/** 페이지 id → 페이지 순서. 없으면 -1 */
export function pageIndexOf(layout: FormLayout, pageId: string): number {
	return layout.pageIndex.get(pageId) ?? -1;
}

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

/** 아직 아무 답도 없을 때 처음 보이는 페이지 */
export function firstPageId(layout: FormLayout): string {
	const { pageVisible } = resolveVisibility(layout, {});
	const first = layout.pages[Math.max(pageVisible.indexOf(1), 0)];
	if (!first) {
		throw new Error("폼 정의에 페이지가 없습니다");
	}
	return first.id;
}
