import { z } from "zod";

/**
 * 탭 메타데이터 (spreadsheets.get의 fields로 필요한 것만 읽는다).
 * 응답 탭을 준비할 때 기존 표·줄무늬·필터와 부딪히지 않게 확인하는 데 쓴다.
 */

/** 응답에서 0인 인덱스는 생략된다 → 0으로 채운다. 끝 인덱스는 없으면 열린 범위 */
export const GridRangeSchema = z.object({
	startRowIndex: z.number().default(0),
	endRowIndex: z.number().optional(),
	startColumnIndex: z.number().default(0),
	endColumnIndex: z.number().optional(),
});

export type GridSpan = z.infer<typeof GridRangeSchema>;

const DropdownConditionSchema = z.looseObject({
	values: z
		.array(z.looseObject({ userEnteredValue: z.string().optional() }))
		.optional(),
});

const TableDataValidationSchema = z.looseObject({
	condition: DropdownConditionSchema.optional(),
});

/** 표 열 속성. 알 수 없는 속성은 그대로 보존한다 */
const TableColumnSchema = z.looseObject({
	columnIndex: z.number().default(0),
	columnName: z.string().optional(),
	columnType: z.string().optional(),
	dataValidationRule: TableDataValidationSchema.optional(),
});

export type TableColumnProperties = z.infer<typeof TableColumnSchema>;

export function dropdownValuesOf(
	column: TableColumnProperties,
): readonly string[] | undefined {
	const values = column.dataValidationRule?.condition?.values;
	if (!values) {
		return undefined;
	}
	const result: string[] = [];
	for (const item of values) {
		if (item.userEnteredValue !== undefined) {
			result.push(item.userEnteredValue);
		}
	}
	return result;
}

const TableSchema = z.object({
	tableId: z.string(),
	name: z.string(),
	range: GridRangeSchema,
	columnProperties: z.array(TableColumnSchema).default([]),
});

export type TableInfo = z.infer<typeof TableSchema>;

export const ConditionalFormatSchema = z.object({
	ranges: z.array(GridRangeSchema).default([]),
	booleanRule: z
		.object({
			condition: z
				.object({
					type: z.string().optional(),
					values: z
						.array(z.object({ userEnteredValue: z.string().optional() }))
						.optional(),
				})
				.optional(),
		})
		.optional(),
});

export interface ConditionalFormatInfo {
	conditionType: string | undefined;
	formula: string | undefined;
	ranges: GridSpan[];
}

export const SheetsResponseSchema = z.object({
	sheets: z
		.array(
			z.object({
				properties: z.object({
					title: z.string(),
					sheetId: z.number(),
					index: z.number().default(0),
				}),
				bandedRanges: z
					.array(
						z.object({
							bandedRangeId: z.number(),
							range: GridRangeSchema.default({
								startRowIndex: 0,
								startColumnIndex: 0,
							}),
						}),
					)
					.optional(),
				basicFilter: z.unknown().optional(),
				conditionalFormats: z.array(ConditionalFormatSchema).optional(),
				tables: z.array(TableSchema).optional(),
			}),
		)
		.optional(),
});

export const SHEETS_FIELDS =
	"sheets(properties(title,sheetId,index),bandedRanges(bandedRangeId,range),basicFilter.range,conditionalFormats(ranges,booleanRule(condition(type,values.userEnteredValue))),tables(tableId,name,range,columnProperties))";

export interface SheetInfo {
	/** 줄무늬(교차 색상) 범위들 */
	bandings: { bandedRangeId: number; range: GridSpan }[];
	/** 조건부 서식 규칙 목록 (순서 = API index) */
	conditionalFormats: ConditionalFormatInfo[];
	hasBasicFilter: boolean;
	/** 스프레드시트 내 탭 위치 (0부터) */
	index?: number;
	sheetId: number;
	/** 시트 "표"들 */
	tables: TableInfo[];
	title: string;
}

export function toConditionalFormatInfo(
	rule: z.infer<typeof ConditionalFormatSchema>,
): ConditionalFormatInfo {
	return {
		ranges: rule.ranges,
		conditionType: rule.booleanRule?.condition?.type,
		formula: rule.booleanRule?.condition?.values?.[0]?.userEnteredValue,
	};
}

export function toSheetInfos(
	body: z.infer<typeof SheetsResponseSchema>,
): SheetInfo[] {
	return (body.sheets ?? []).map((sheet) => ({
		...sheet.properties,
		bandings: sheet.bandedRanges ?? [],
		conditionalFormats: (sheet.conditionalFormats ?? []).map(
			toConditionalFormatInfo,
		),
		hasBasicFilter: sheet.basicFilter !== undefined,
		tables: sheet.tables ?? [],
	}));
}
