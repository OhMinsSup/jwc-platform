import {
	ANCHOR_ALLOWED_TYPES,
	anchorIneligibilityReason,
} from "@jwc/form-core/definition/anchors";
import type { AnchorRole } from "@jwc/form-core/definition/anchors";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { FieldDef, FieldType } from "@jwc/form-core/definition/fields";
import { formLayout } from "@jwc/form-core/definition/layout";
import type { FormLayout } from "@jwc/form-core/definition/layout";

import { isConditionSource } from "./conditions";

/**
 * 정의에서 한 번에 계산하는 조회용 인덱스: 표시 순서 레이아웃 + id로 찾기.
 * 컴포넌트마다 find/filter를 반복하지 않고, 상태가 바뀔 때 한 번만 만든다 (O(n)).
 */
export interface EditorIndex extends FormLayout {
	byId: ReadonlyMap<string, FieldDef>;
}

export function buildIndex(definition: FormDefinition): EditorIndex {
	return {
		...formLayout(definition),
		byId: new Map(definition.fields.map((field) => [field.id, field])),
	};
}

/** 질문이 놓인 페이지 순서. 놓이지 않았으면 undefined */
function pageIndexOfField(
	index: EditorIndex,
	fieldId: string,
): number | undefined {
	const slot = index.slotOf.get(fieldId);
	return slot === undefined ? undefined : index.pageOfSlot[slot];
}

/** 질문 조건에 쓸 수 있는 후보: 자기보다 앞에 표시되는 답변형 질문 */
export function fieldConditionSources(
	index: EditorIndex,
	fieldId: string,
): FieldDef[] {
	const self = index.slotOf.get(fieldId) ?? index.fields.length;
	return index.fields.slice(0, self).filter(isConditionSource);
}

/** 페이지 조건 후보: 이전 페이지들의 답변형 질문 */
export function pageConditionSources(
	index: EditorIndex,
	pageIndex: number,
): FieldDef[] {
	const end = index.pageStart[pageIndex] ?? index.fields.length;
	return index.fields.slice(0, end).filter(isConditionSource);
}

export interface MoveTarget {
	index: number;
	pageId: string;
}

/**
 * 위/아래 이동 목적지. 페이지 경계에서는 이웃 페이지로 넘어간다
 * (드래그 없이 키보드/버튼만으로 모든 위치에 갈 수 있게).
 */
export function moveTarget(
	definition: FormDefinition,
	fieldId: string,
	delta: -1 | 1,
): MoveTarget | null {
	const pageIndex = definition.pages.findIndex((p) =>
		p.fieldIds.includes(fieldId),
	);
	const page = definition.pages[pageIndex];
	if (!page) {
		return null;
	}
	const position = page.fieldIds.indexOf(fieldId) + delta;
	if (position >= 0 && position < page.fieldIds.length) {
		return { pageId: page.id, index: position };
	}
	const neighbor = definition.pages[pageIndex + delta];
	if (!neighbor) {
		return null;
	}
	return {
		pageId: neighbor.id,
		index: delta < 0 ? neighbor.fieldIds.length : 0,
	};
}

export interface FieldChoice {
	/** 선택할 수 없는 이유. 없으면 선택 가능 */
	disabledReason?: string;
	field: FieldDef;
}

/**
 * 식별/연락처/결제 기준 질문 후보.
 * form-core 무결성 규칙(필수 + 조건 없음 + 허용 타입)을 그대로 적용해 고를 수 없는 항목은 이유와 함께 비활성화한다.
 */
export function anchorChoices(
	definition: FormDefinition,
	index: EditorIndex,
	role: AnchorRole,
): FieldChoice[] {
	const allowedTypes: readonly FieldType[] = ANCHOR_ALLOWED_TYPES[role];
	return index.fields
		.filter((field) => allowedTypes.includes(field.type))
		.map((field) => {
			const page = definition.pages[pageIndexOfField(index, field.id) ?? -1];
			const disabledReason = anchorIneligibilityReason(
				field,
				Boolean(page?.showIf),
			);
			return disabledReason ? { field, disabledReason } : { field };
		});
}
