import type { FormDefinition, PageDef } from "./definition";
import type { FieldDef } from "./fields";

/**
 * 정의의 표시 순서를 평면 배열로 편 것. 필드는 슬롯(페이지 순서 → 페이지 안 순서) 번호로 가리키고,
 * 페이지 i의 필드는 슬롯 [pageStart[i], pageStart[i + 1]) 구간이다.
 * 표시 판정·검증·시트 열·편집기가 모두 이 순서를 쓴다.
 * 편집 중인 초안도 받는다: 없는 id는 건너뛰고, 두 번 놓인 필드는 처음 자리만 쓴다.
 */
export interface FormLayout {
	/** 슬롯 → 필드 */
	fields: readonly FieldDef[];
	/** 슬롯 → 페이지 순서 */
	pageOfSlot: Uint16Array;
	/** 페이지 순서 → 첫 슬롯 (길이 = 페이지 수 + 1, 마지막은 필드 수) */
	pageStart: Uint16Array;
	pages: readonly PageDef[];
	/** 필드 id → 슬롯 */
	slotOf: ReadonlyMap<string, number>;
	/** 어느 페이지에도 놓이지 않은 필드 (정의 순서) */
	unplaced: readonly FieldDef[];
}

export function formLayout(definition: FormDefinition): FormLayout {
	const byId = new Map(definition.fields.map((field) => [field.id, field]));
	const fields: FieldDef[] = [];
	const pageOf: number[] = [];
	const slotOf = new Map<string, number>();
	const pageStart = new Uint16Array(definition.pages.length + 1);
	for (const [pageIndex, page] of definition.pages.entries()) {
		pageStart[pageIndex] = fields.length;
		for (const id of page.fieldIds) {
			const field = byId.get(id);
			if (field && !slotOf.has(id)) {
				slotOf.set(id, fields.length);
				fields.push(field);
				pageOf.push(pageIndex);
			}
		}
	}
	pageStart[definition.pages.length] = fields.length;
	return {
		pages: definition.pages,
		fields,
		slotOf,
		pageStart,
		pageOfSlot: Uint16Array.from(pageOf),
		unplaced: definition.fields.filter((field) => !slotOf.has(field.id)),
	};
}

/** 페이지 순서의 슬롯 구간 [start, end) */
export function pageSlots(
	layout: FormLayout,
	pageIndex: number,
): { end: number; start: number } {
	return {
		start: layout.pageStart[pageIndex] ?? 0,
		end: layout.pageStart[pageIndex + 1] ?? 0,
	};
}

/** 페이지 id → 페이지 순서. 없으면 -1 */
export function pageIndexOf(layout: FormLayout, pageId: string): number {
	return layout.pages.findIndex((page) => page.id === pageId);
}
