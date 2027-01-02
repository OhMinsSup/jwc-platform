import type { SheetWriteCell } from "@jwc/form-core/sheet/record";
import { columnLetter, SheetsApiError } from "@jwc/google/sheets-client";
import type { SheetsClient } from "@jwc/google/sheets-client";
import { sameSheetTitle } from "@jwc/google/spreadsheet-ref";

import { ownTableOf } from "./layout-plan";
import { a1 as range } from "./sheet-layout";

const BAD_REQUEST = 400;

/** 없는 탭·표를 가리킨 요청에 Sheets API가 돌려주는 오류 */
export function isBadRequest(error: unknown): boolean {
	return error instanceof SheetsApiError && error.status === BAD_REQUEST;
}

interface TableHandle {
	sheetId: number;
	tableId: string;
}

/** 탭의 응답 표(A1에서 시작하는 시트 "표"). 탭이나 표가 없으면 null */
async function responseTableOf(
	client: SheetsClient,
	sheetName: string,
): Promise<TableHandle | null> {
	const tabs = await client.listSheets();
	const info = tabs.find((sheet) => sameSheetTitle(sheet.title, sheetName));
	const table = ownTableOf(info);
	return info && table
		? { sheetId: info.sheetId, tableId: table.tableId }
		: null;
}

/**
 * 새 응답 행 추가. 탭에 응답 표가 있으면 표 본문에 넣어 표가 함께 늘어나게 하고,
 * 없으면(표를 만들 수 없던 탭) 시트 끝에 값을 붙인다.
 * 읽은 표가 그새 지워졌으면(400, 반영되지 않음) 탭 정보를 다시 읽어 한 번만 다시 시도한다.
 */
export async function appendSheetRow(
	client: SheetsClient,
	sheetName: string,
	headers: string[],
	row: SheetWriteCell[],
	retried = false,
): Promise<void> {
	const table = await responseTableOf(client, sheetName);
	if (table) {
		try {
			await client.appendTableRows(table, [row]);
			return;
		} catch (error) {
			if (retried || !isBadRequest(error)) {
				throw error;
			}
			await appendSheetRow(client, sheetName, headers, row, true);
			return;
		}
	}
	await client.appendValues(
		range(sheetName, `A1:${columnLetter(headers.length)}1`),
		[row.map((cell) => cell ?? "")],
	);
}
