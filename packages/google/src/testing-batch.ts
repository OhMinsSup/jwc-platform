import { z } from "zod";

import type { ReadCell } from "./cell-data";
import {
	ConditionalFormatSchema,
	GridRangeSchema,
	toConditionalFormatInfo,
} from "./sheet-info";
import type { SheetInfo, TableInfo } from "./sheet-info";

/**
 * FakeSheets가 처리하는 batchUpdate 요청(표·조건부 서식·탭 이름 변경) 파싱·반영 헬퍼.
 */

const SheetRangeSchema = GridRangeSchema.extend({ sheetId: z.number() });

const AddTableRequestSchema = z.object({
	addTable: z.object({
		table: z.object({
			name: z.string(),
			range: SheetRangeSchema,
			columnProperties: z
				.array(z.looseObject({ columnIndex: z.number().default(0) }))
				.default([]),
		}),
	}),
});

const UpdateTableRequestSchema = z.object({
	updateTable: z.object({
		table: z.object({
			tableId: z.string(),
			range: SheetRangeSchema,
			columnProperties: z
				.array(z.looseObject({ columnIndex: z.number().default(0) }))
				.default([]),
		}),
	}),
});

const UpdateSheetTitleSchema = z.object({
	updateSheetProperties: z.object({
		properties: z.object({
			sheetId: z.number(),
			title: z.string().optional(),
			index: z.number().optional(),
		}),
	}),
});

const ConditionalRuleSchema = ConditionalFormatSchema.extend({
	ranges: z.array(SheetRangeSchema),
});

const ConditionalFormatRequestSchema = z.union([
	z.object({
		addConditionalFormatRule: z.object({
			index: z.number().default(0),
			rule: ConditionalRuleSchema,
		}),
	}),
	z.object({
		updateConditionalFormatRule: z.object({
			sheetId: z.number(),
			index: z.number(),
			rule: ConditionalRuleSchema,
		}),
	}),
]);

export interface FakeSheetsState {
	batchCount: () => number;
	ids: Map<string, number>;
	meta: Map<string, Partial<SheetInfo>>;
	tabs: Map<string, ReadCell[][]>;
	titleBySheetId: (sheetId: number) => string | undefined;
}

function reorderTabEntries(
	entries: [string, ReadCell[][]][],
	oldTitle: string,
	nextTitle: string,
	targetIndex: number | undefined,
): [string, ReadCell[][]][] {
	const renamed = entries.map<[string, ReadCell[][]]>(([key, grid]) => [
		key === oldTitle ? nextTitle : key,
		grid,
	]);
	if (targetIndex === undefined) {
		return renamed;
	}
	const from = renamed.findIndex(([key]) => key === nextTitle);
	if (from === -1) {
		return renamed;
	}
	const [moved] = renamed.splice(from, 1);
	if (!moved) {
		return renamed;
	}
	const clamped = Math.max(0, Math.min(targetIndex, renamed.length));
	renamed.splice(clamped, 0, moved);
	return renamed;
}

function recordSheetRename(state: FakeSheetsState, request: unknown): void {
	const parsed = UpdateSheetTitleSchema.safeParse(request);
	if (!parsed.success) {
		return;
	}
	const {
		sheetId,
		title: nextTitle,
		index: targetIndex,
	} = parsed.data.updateSheetProperties.properties;
	const oldTitle = state.titleBySheetId(sheetId);
	if (oldTitle === undefined) {
		return;
	}
	const finalTitle = nextTitle ?? oldTitle;
	const reordered = reorderTabEntries(
		[...state.tabs.entries()],
		oldTitle,
		finalTitle,
		targetIndex,
	);
	state.tabs.clear();
	for (const [key, grid] of reordered) {
		state.tabs.set(key, grid);
	}
	if (finalTitle !== oldTitle) {
		const meta = state.meta.get(oldTitle);
		if (meta) {
			state.meta.delete(oldTitle);
			state.meta.set(finalTitle, meta);
		}
		state.ids.delete(oldTitle);
		state.ids.set(finalTitle, sheetId);
	}
}

function recordTable(state: FakeSheetsState, request: unknown): void {
	const parsed = AddTableRequestSchema.safeParse(request);
	if (!parsed.success) {
		return;
	}
	const { table } = parsed.data.addTable;
	const title = state.titleBySheetId(table.range.sheetId);
	if (title === undefined) {
		return;
	}
	const meta = state.meta.get(title) ?? {};
	const added: TableInfo = {
		...table,
		tableId: `table-${state.batchCount()}`,
	};
	meta.tables = [...(meta.tables ?? []), added];
	state.meta.set(title, meta);
}

function recordTableUpdate(state: FakeSheetsState, request: unknown): void {
	const parsed = UpdateTableRequestSchema.safeParse(request);
	if (!parsed.success) {
		return;
	}
	const { table } = parsed.data.updateTable;
	const title = state.titleBySheetId(table.range.sheetId);
	if (title === undefined) {
		return;
	}
	const meta = state.meta.get(title) ?? {};
	meta.tables = (meta.tables ?? []).map((existing) =>
		existing.tableId === table.tableId
			? {
					...existing,
					range: table.range,
					columnProperties: table.columnProperties,
				}
			: existing,
	);
	state.meta.set(title, meta);
}

function recordConditionalFormat(
	state: FakeSheetsState,
	request: unknown,
): void {
	const parsed = ConditionalFormatRequestSchema.safeParse(request);
	if (!parsed.success) {
		return;
	}
	const payload = parsed.data;
	const sheetId =
		"addConditionalFormatRule" in payload
			? payload.addConditionalFormatRule.rule.ranges[0]?.sheetId
			: payload.updateConditionalFormatRule.sheetId;
	const title =
		sheetId === undefined ? undefined : state.titleBySheetId(sheetId);
	if (title === undefined) {
		return;
	}
	const meta = state.meta.get(title) ?? {};
	const rules = [...(meta.conditionalFormats ?? [])];
	const { index, rule } =
		"addConditionalFormatRule" in payload
			? payload.addConditionalFormatRule
			: payload.updateConditionalFormatRule;
	const info = toConditionalFormatInfo({
		...rule,
		ranges: rule.ranges.map(({ sheetId: _s, ...span }) => span),
	});
	if ("addConditionalFormatRule" in payload) {
		rules.splice(index, 0, info);
	} else {
		rules[index] = info;
	}
	meta.conditionalFormats = rules;
	state.meta.set(title, meta);
}

export function applyFakeBatchRequest(
	state: FakeSheetsState,
	request: unknown,
): void {
	if (typeof request !== "object" || request === null) {
		return;
	}
	if ("updateSheetProperties" in request) {
		recordSheetRename(state, request);
	} else if ("addTable" in request) {
		recordTable(state, request);
	} else if ("updateTable" in request) {
		recordTableUpdate(state, request);
	} else if (
		"addConditionalFormatRule" in request ||
		"updateConditionalFormatRule" in request
	) {
		recordConditionalFormat(state, request);
	}
}
