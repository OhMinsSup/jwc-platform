import { parseFormDefinition } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { retreat2026Definition } from "@jwc/form-core/samples/retreat-2026";
import { headerRow } from "@jwc/form-core/sheet/columns";
import type { SheetInfo, TableInfo } from "@jwc/google/sheet-info";
import { describe, expect, it } from "vite-plus/test";

import { planSheetLayout } from "../src/google-sheets/layout-plan";
import { VALUE_FORMATS } from "../src/google-sheets/sheet-style";

const TAB = "신청자목록";

function definition(): FormDefinition {
	const parsed = parseFormDefinition(retreat2026Definition);
	if (!parsed.ok) {
		throw new Error("fixture invalid");
	}
	return parsed.definition;
}

function definitionWithDateTime(): FormDefinition {
	const base = definition();
	const parsed = parseFormDefinition({
		...base,
		fields: [
			...base.fields,
			{
				id: "arrival_at",
				type: "datetime",
				label: "참석(픽업) 희망 일시",
				columnHeader: "참석일시",
				stepMinutes: 30,
			},
		],
		pages: base.pages.map((page) =>
			page.id === "attendance"
				? { ...page, fieldIds: [...page.fieldIds, "arrival_at"] }
				: page,
		),
	});
	if (!parsed.ok) {
		throw new Error("datetime fixture invalid");
	}
	return parsed.definition;
}

function info(overrides: Partial<SheetInfo> = {}): SheetInfo {
	return {
		title: TAB,
		sheetId: 1,
		bandings: [],
		conditionalFormats: [],
		hasBasicFilter: false,
		tables: [],
		...overrides,
	};
}

function ownTable(
	endColumnIndex: number,
	columnProperties: TableInfo["columnProperties"],
): TableInfo {
	return {
		tableId: "t1",
		name: TAB,
		range: {
			startRowIndex: 0,
			endRowIndex: 10,
			startColumnIndex: 0,
			endColumnIndex,
		},
		columnProperties,
	};
}

describe("기존 표 열 타입·선택지 자동 동기화", () => {
	const def = definition();
	const headers = headerRow(def);

	it("단일선택(DROPDOWN)에서 체크박스(TEXT)로 바뀐 열의 표 타입과 서식을 동기화한다", () => {
		const tfIndex = headers.indexOf("섬김 지원");
		const table = ownTable(headers.length, [
			{ columnIndex: 0, columnName: "ID", columnType: "TEXT" },
			{
				columnIndex: tfIndex,
				columnName: "섬김 지원",
				columnType: "DROPDOWN",
				dataValidationRule: {
					condition: {
						type: "ONE_OF_LIST",
						values: [
							{ userEnteredValue: "없음" },
							{ userEnteredValue: "찬양팀" },
						],
					},
				},
			},
		]);
		const result = planSheetLayout(def, TAB, {
			info: info({ tables: [table] }),
			headers,
			rowCount: 1,
			tableNames: new Set(),
		});
		if (result.table.action !== "extend") {
			throw new Error("extend 계획이어야 합니다");
		}
		const syncedTf = result.table.columnProperties.find(
			(col) => col.columnIndex === tfIndex,
		);
		expect(syncedTf).toStrictEqual({
			columnIndex: tfIndex,
			columnName: "섬김 지원",
			columnType: "TEXT",
		});
		const tfColPlan = result.columns.find((col) => col.index === tfIndex);
		expect(tfColPlan?.numberFormat).toStrictEqual(
			VALUE_FORMATS.text.numberFormat,
		);
	});

	it("이전 버전의 통짜 '참석일시' 열이 있는 표는 날짜·시간 열을 더하고 기존 열은 보존한다", () => {
		const dtDef = definitionWithDateTime();
		const dtHeaders = headerRow(dtDef);
		const legacy = dtHeaders
			.filter((header) => header !== "참석시간")
			.map((header) => (header === "참석일자" ? "참석일시" : header));
		const table = ownTable(legacy.length, [
			{
				columnIndex: legacy.indexOf("참석일시"),
				columnName: "참석일시",
				columnType: "DATE_TIME",
			},
		]);
		const result = planSheetLayout(dtDef, TAB, {
			info: info({ tables: [table] }),
			headers: legacy,
			rowCount: 1,
			tableNames: new Set(),
		});
		if (result.table.action !== "extend") {
			throw new Error("extend 계획이어야 합니다");
		}
		expect(
			result.table.columnProperties
				.slice(1)
				.map((column) => [column.columnName, column.columnType]),
		).toStrictEqual([
			["참석일자", "DATE"],
			["참석시간", "TIME"],
		]);
		expect(result.table.columnProperties[0]?.columnType).toBe("DATE_TIME");
	});

	it("일시 질문은 날짜(DATE)·시간(TIME) 열로 나뉘고 기존 열에도 날짜 서식을 다시 건다", () => {
		const dtDef = definitionWithDateTime();
		const dtHeaders = headerRow(dtDef);
		const created = planSheetLayout(dtDef, TAB, {
			info: undefined,
			headers: [],
			rowCount: 1,
			tableNames: new Set(),
		});
		const dateCol =
			created.table.action === "create"
				? created.table.columns.find((c) => c.columnName === "참석일자")
				: undefined;
		const timeCol =
			created.table.action === "create"
				? created.table.columns.find((c) => c.columnName === "참석시간")
				: undefined;
		expect([dateCol?.columnType, timeCol?.columnType]).toStrictEqual([
			"DATE",
			"TIME",
		]);
		const existing = planSheetLayout(dtDef, TAB, {
			info: info({ tables: [ownTable(dtHeaders.length, [])] }),
			headers: dtHeaders,
			rowCount: 1,
			tableNames: new Set(),
		});
		expect(existing.columns.every((column) => column.width === null)).toBe(
			true,
		);
		expect(
			existing.columns.find(
				(column) => column.index === dtHeaders.indexOf("참석일자"),
			)?.numberFormat,
		).toStrictEqual(VALUE_FORMATS.date.numberFormat);
	});
});
