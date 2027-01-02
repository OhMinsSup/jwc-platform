import { filledSheets } from "./document";
import type { PrintDocument, Sheet } from "./document";

/** 소책자는 늘 양면이다 */
export function isDuplex({ arrange, duplex }: PrintDocument): boolean {
	return duplex || arrange === "booklet";
}

/** 인쇄할 면. 빈 장은 빼지만, 양면이면 앞뒤 짝이 밀리지 않게 중간의 빈 면을 남긴다 */
export function printedSheets(document: PrintDocument): readonly Sheet[] {
	const filled = filledSheets(document);
	const last = filled.at(-1);
	return isDuplex(document) && last
		? document.sheets.slice(0, document.sheets.indexOf(last) + 1)
		: filled;
}

/** 인쇄에 드는 종이 수 */
export function paperCount(document: PrintDocument): number {
	const sides = printedSheets(document).length;
	return isDuplex(document) ? Math.ceil(sides / 2) : sides;
}

/** 양면 인쇄에서 뒷면이 거꾸로 나오지 않게 종이를 넘기는 쪽. 소책자는 접는 선과 나란한 짧은 쪽이다 */
export function flipEdge({ arrange, paper }: PrintDocument): "long" | "short" {
	return arrange === "booklet" || paper.orientation === "landscape"
		? "short"
		: "long";
}

/** 면의 이름 (예: "2장", 양면이면 "1장 뒷면") */
export function sheetName(index: number, duplex: boolean): string {
	return duplex
		? `${Math.floor(index / 2) + 1}장 ${index % 2 === 0 ? "앞면" : "뒷면"}`
		: `${index + 1}장`;
}
