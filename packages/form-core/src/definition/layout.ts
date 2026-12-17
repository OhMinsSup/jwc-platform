import { fieldValueChecker } from "../field-types/values";
import type { ValueChecker } from "../field-types/values";
import { toSlotCondition } from "../logic/conditions";
import type { SlotCondition } from "../logic/conditions";
import type { FormDefinition, PageDef } from "./definition";
import type { FieldDef } from "./fields";

/**
 * 정의를 한 번 펴서 만든 실행 모델. 필드는 슬롯(페이지 순서 → 페이지 안 순서) 번호로 가리키고,
 * 페이지 i의 필드는 슬롯 [pageStart[i], pageStart[i + 1]) 구간이다.
 * 표시 조건은 슬롯 번호로, 값 검사기는 슬롯마다 미리 만들어 둔다.
 * 표시 판정·검증·대화·시트 열·편집기가 모두 이 순서를 쓴다.
 * 편집 중인 초안도 받는다: 없는 id는 건너뛰고, 두 번 놓인 필드는 처음 자리만 쓴다.
 */
export interface FormLayout {
	/** 필드 id → 필드 (어느 페이지에도 놓이지 않은 필드 포함) */
	byId: ReadonlyMap<string, FieldDef>;
	/** 슬롯 → 값 검사기 */
	checkers: readonly ValueChecker[];
	/** 슬롯 → 표시 조건 (없으면 null) */
	fieldShow: readonly (SlotCondition | null)[];
	/** 슬롯 → 필드 */
	fields: readonly FieldDef[];
	/** 페이지 id → 페이지 순서 */
	pageIndex: ReadonlyMap<string, number>;
	/** 슬롯 → 페이지 순서 */
	pageOfSlot: Uint16Array;
	/** 페이지 순서 → 표시 조건 (없으면 null) */
	pageShow: readonly (SlotCondition | null)[];
	/** 페이지 순서 → 첫 슬롯 (길이 = 페이지 수 + 1, 마지막은 필드 수) */
	pageStart: Uint16Array;
	pages: readonly PageDef[];
	/** 필드 id → 슬롯 */
	slotOf: ReadonlyMap<string, number>;
	/** 어느 페이지에도 놓이지 않은 필드 (정의 순서) */
	unplaced: readonly FieldDef[];
}

function placeFields(
	definition: FormDefinition,
	byId: ReadonlyMap<string, FieldDef>,
) {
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
	return { fields, pageOfSlot: Uint16Array.from(pageOf), pageStart, slotOf };
}

export function formLayout(definition: FormDefinition): FormLayout {
	const byId = new Map(definition.fields.map((field) => [field.id, field]));
	const placed = placeFields(definition, byId);
	const { fields, slotOf } = placed;
	return {
		...placed,
		byId,
		pages: definition.pages,
		pageIndex: new Map(definition.pages.map((page, index) => [page.id, index])),
		fieldShow: fields.map((field) =>
			field.showIf ? toSlotCondition(field.showIf, slotOf) : null,
		),
		pageShow: definition.pages.map((page) =>
			page.showIf ? toSlotCondition(page.showIf, slotOf) : null,
		),
		checkers: fields.map((field) => fieldValueChecker(field)),
		unplaced: definition.fields.filter((field) => !slotOf.has(field.id)),
	};
}
