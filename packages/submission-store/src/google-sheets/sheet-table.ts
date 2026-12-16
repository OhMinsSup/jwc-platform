import type { FormDefinition } from "@jwc/form-core/definition/definition";
import {
	PAID_LABELS,
	systemColumnOf,
} from "@jwc/form-core/definition/system-columns";
import { exemptionOf } from "@jwc/form-core/payment";
import {
	missingHeaders,
	sheetPlan,
	systemColumnIndex,
} from "@jwc/form-core/sheet/columns";
import type {
	ParsedSheetRow,
	SheetRecord,
	SheetWriteCell,
} from "@jwc/form-core/sheet/record";
import { createSheetRowParser, toSheetRow } from "@jwc/form-core/sheet/rows";
import type { ReadCell } from "@jwc/google/cell-data";
import { columnLetter, SheetsApiError } from "@jwc/google/sheets-client";
import type { SheetsClient } from "@jwc/google/sheets-client";

import { a1 as range, ensureSheetLayout } from "./sheet-layout";
import { appendSheetRow } from "./table-append";

/**
 * Google Sheets 탭 1개를 표처럼 다루는 저수준 함수 (어댑터 store.ts가 사용). 탭 준비/디자인은 sheet-layout.ts.
 * - 1행은 헤더. 헤더 텍스트로 컬럼을 찾으므로 운영자가 열 순서를 바꿔도 동작한다.
 * - 행은 응답 ID 컬럼으로 찾는다 (정렬/필터 후에도 안전).
 */

const HEADER_RANGE_COLUMNS = "1:1";
const DEFAULT_ID_COLUMN = "A:A";
const BAD_REQUEST = 400;

export class SheetLayoutError extends Error {
	override name = "SheetLayoutError";
}

/** 탭이 없으면(운영자가 삭제, 발행 전 등) Sheets API는 400을 준다 → 빈 표로 본다 */
async function readValuesIfTabExists(
	client: SheetsClient,
	a1: string,
): Promise<ReadCell[][]> {
	try {
		return await client.getValues(a1);
	} catch (error) {
		if (error instanceof SheetsApiError && error.status === BAD_REQUEST) {
			return [];
		}
		throw error;
	}
}

/**
 * 1행(헤더)과 기본 ID 열(A:A)을 batchGet 1회로 함께 읽는다.
 * 탭이 없으면(400) null을 돌려준다.
 */
async function readHeaderAndDefaultId(
	client: SheetsClient,
	sheetName: string,
): Promise<{ headers: string[]; colA: ReadCell[][] } | null> {
	try {
		const [headerRows = [], colA = []] = await client.batchGetValues([
			range(sheetName, HEADER_RANGE_COLUMNS),
			range(sheetName, DEFAULT_ID_COLUMN),
		]);
		const [firstRow = []] = headerRows;
		return {
			headers: firstRow.map((header) => String(header).trim()),
			colA,
		};
	} catch (error) {
		if (isBadRequest(error)) {
			return null;
		}
		throw error;
	}
}

function idColumnIndex(headers: string[]): number {
	const index = systemColumnIndex(headers, "id");
	if (index === -1) {
		throw new SheetLayoutError(
			`시트에 "${systemColumnOf("id").header}" 컬럼이 없습니다`,
		);
	}
	return index;
}

function matchRowNumber(cells: ReadCell[][], id: string): number | null {
	const index = cells.findIndex(
		(row, i) => i > 0 && String(row[0] ?? "").trim() === id,
	);
	return index === -1 ? null : index + 1;
}

/** 응답 ID로 시트 행 번호(1-base)를 찾는다. 기본 위치(A열)면 미리 읽은 colA를 재사용한다 */
async function findRowNumber(
	client: SheetsClient,
	sheetName: string,
	headers: string[],
	id: string,
	colA?: ReadCell[][],
): Promise<number | null> {
	const colIndex = idColumnIndex(headers);
	if (colIndex === 0 && colA !== undefined) {
		return matchRowNumber(colA, id);
	}
	const letter = columnLetter(colIndex + 1);
	const cells = await client.getValues(range(sheetName, `${letter}:${letter}`));
	return matchRowNumber(cells, id);
}

function isBadRequest(error: unknown): boolean {
	return error instanceof SheetsApiError && error.status === BAD_REQUEST;
}

/**
 * 재제출에서 면제(VIP) → 일반으로 바뀐 경우, 기존 시트 셀의 "면제"를 "미납"으로 되돌린다.
 * 이미 "납입"/"미납"이었던 일반 응답은 건드리지 않는다(null 유지).
 */
async function clearStaleExemptPaid(
	client: SheetsClient,
	sheetName: string,
	headers: string[],
	rowNumber: number,
	row: SheetWriteCell[],
): Promise<void> {
	const paidIndex = systemColumnIndex(headers, "paid");
	if (paidIndex === -1 || row[paidIndex] !== null) {
		return;
	}
	const cell = `${columnLetter(paidIndex + 1)}${rowNumber}`;
	const [existing] = await client.getValues(range(sheetName, cell));
	if (String(existing?.[0] ?? "").trim() === PAID_LABELS.exempt) {
		row[paidIndex] = PAID_LABELS.false;
	}
}

/**
 * 레코드 쓰기: 행이 있으면 갱신, 없으면 추가. 재시도해도 중복 행이 생기지 않는다.
 * 탭 정보(표 ID)는 새 행을 추가할 때만 읽는다.
 */
export async function writeRecord(
	client: SheetsClient,
	sheetName: string,
	definition: FormDefinition,
	record: SheetRecord,
): Promise<void> {
	const initial = await readHeaderAndDefaultId(client, sheetName);
	let headers = initial?.headers ?? [];
	let colA = initial?.colA;
	const plan = sheetPlan(definition);
	if (missingHeaders(plan, headers).length > 0) {
		headers = await ensureSheetLayout(client, sheetName, definition);
		colA = undefined;
	}
	const row = toSheetRow(plan, headers, record);
	const rowNumber = await findRowNumber(
		client,
		sheetName,
		headers,
		record.id,
		colA,
	);
	if (rowNumber === null) {
		await appendSheetRow(client, sheetName, headers, row);
		return;
	}
	if (
		definition.payment?.exemption !== undefined &&
		record.paid === undefined &&
		exemptionOf(definition, record.answers) === null
	) {
		await clearStaleExemptPaid(client, sheetName, headers, rowNumber, row);
	}
	const lastColumn = columnLetter(headers.length);
	await client.updateValues(
		range(sheetName, `A${rowNumber}:${lastColumn}${rowNumber}`),
		[row],
	);
}

/** 납입여부 셀만 쓴다. 응답 행이 없으면 false */
export async function writePaidCell(
	client: SheetsClient,
	sheetName: string,
	id: string,
	paid: boolean,
): Promise<boolean> {
	const initial = await readHeaderAndDefaultId(client, sheetName);
	if (!initial) {
		return false;
	}
	const { headers, colA } = initial;
	const paidIndex = systemColumnIndex(headers, "paid");
	if (paidIndex === -1) {
		throw new SheetLayoutError(
			`시트에 "${systemColumnOf("paid").header}" 컬럼이 없습니다`,
		);
	}
	const rowNumber = await findRowNumber(client, sheetName, headers, id, colA);
	if (rowNumber === null) {
		return false;
	}
	const cell = `${columnLetter(paidIndex + 1)}${rowNumber}`;
	await client.updateValues(range(sheetName, cell), [
		[paid ? PAID_LABELS.true : PAID_LABELS.false],
	]);
	return true;
}

/**
 * 시트 전체를 읽어 행 순서대로 반환 (목록/알림 배치용, API 호출 1회).
 * 응답 ID가 없는 행(운영자가 직접 추가한 메모 행 등)은 건너뛴다. 같은 ID가 여러 행이면 첫 행만 쓴다.
 */
export async function readAllRecords(
	client: SheetsClient,
	sheetName: string,
	definition: FormDefinition,
): Promise<ParsedSheetRow[]> {
	const [headerCells = [], ...rows] = await readValuesIfTabExists(
		client,
		range(sheetName, "A:ZZ"),
	);
	const headers = headerCells.map((header) => String(header).trim());
	const parseRow = createSheetRowParser(sheetPlan(definition), headers);
	const seen = new Set<string>();
	const records: ParsedSheetRow[] = [];
	for (const cells of rows) {
		const parsed = parseRow(cells);
		if (parsed.id && !seen.has(parsed.id)) {
			seen.add(parsed.id);
			records.push(parsed);
		}
	}
	return records;
}

/** 단일 응답 읽기 (헤더+ID 열 batchGet 1회 + 행 1회 = API 호출 2회). 탭이 없으면 null */
export async function readRecord(
	client: SheetsClient,
	sheetName: string,
	definition: FormDefinition,
	id: string,
): Promise<ParsedSheetRow | null> {
	const initial = await readHeaderAndDefaultId(client, sheetName);
	if (!initial || initial.headers.length === 0) {
		return null;
	}
	const { headers, colA } = initial;
	const rowNumber = await findRowNumber(client, sheetName, headers, id, colA);
	if (rowNumber === null) {
		return null;
	}
	const [cells = []] = await client.getValues(
		range(
			sheetName,
			`A${rowNumber}:${columnLetter(headers.length)}${rowNumber}`,
		),
	);
	return createSheetRowParser(sheetPlan(definition), headers)(cells);
}
