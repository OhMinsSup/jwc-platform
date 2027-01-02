import type { PrintDocument } from "./document";

/** 장을 통째로 다루는 편집. 바뀔 것이 없으면 받은 문서를 그대로 돌려준다 */
export function duplicateSheet(
	document: PrintDocument,
	sheetId: number,
): PrintDocument {
	const index = document.sheets.findIndex(({ id }) => id === sheetId);
	const source = document.sheets[index];
	if (!source) {
		return document;
	}
	const copy = { ...source, id: document.nextSheetId };
	return {
		...document,
		nextSheetId: document.nextSheetId + 1,
		sheets: document.sheets.toSpliced(index + 1, 0, copy),
	};
}

export function removeSheet(
	document: PrintDocument,
	sheetId: number,
): PrintDocument {
	return {
		...document,
		sheets: document.sheets.filter(({ id }) => id !== sheetId),
	};
}

/** 장의 차례를 한 칸 앞(-1)이나 뒤(1)로 옮긴다 */
export function moveSheet(
	document: PrintDocument,
	sheetId: number,
	step: -1 | 1,
): PrintDocument {
	const index = document.sheets.findIndex(({ id }) => id === sheetId);
	const sheet = document.sheets[index];
	const target = index + step;
	if (!sheet || target < 0 || target >= document.sheets.length) {
		return document;
	}
	return {
		...document,
		sheets: document.sheets.toSpliced(index, 1).toSpliced(target, 0, sheet),
	};
}
