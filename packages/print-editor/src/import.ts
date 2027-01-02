import { PAGES_PER_LEAF } from "./booklet";
import type { Arrange, ImageInfo, Paper, PrintDocument } from "./document";
import { addImages, arrangeAll, turnPaper } from "./edits";
import { paperFor } from "./orientation";

/** 처음 올린 이미지를 놓는 법. 방향이 auto면 이미지가 덜 잘리는 쪽 */
export interface ImportSetup {
	arrange: Arrange;
	orientation: "auto" | Paper["orientation"];
}

/** 장수로 짐작한 배치. 4의 배수면 접는 소책자가 빈 쪽 없이 나온다 */
export function suggestedArrange(count: number): Arrange {
	if (count === 1) {
		return "repeat";
	}
	return count % PAGES_PER_LEAF === 0 ? "booklet" : "sequence";
}

/** 빈 문서면 고른 방법으로 놓고, 아니면 지금 배치에 이어서 놓는다 */
export function importImages(
	document: PrintDocument,
	images: readonly ImageInfo[],
	{ arrange, orientation }: ImportSetup,
): PrintDocument {
	if (document.images.length > 0) {
		return addImages(document, images);
	}
	const paper =
		orientation === "auto" ? paperFor(document.paper, images) : document.paper;
	const placed = arrangeAll(
		{ ...document, images: [...images], paper },
		arrange,
	);
	return orientation === "auto" ? placed : turnPaper(placed, orientation);
}

/** 이 번호부터의 이미지가 처음 놓인 장의 차례. 새로 올린 것을 보여 줄 때 여기서 시작한다 */
export function firstSheetFrom(document: PrintDocument, image: number): number {
	const index = document.sheets.findIndex(({ slots }) =>
		slots.some((slot) => slot !== null && slot.image >= image),
	);
	return Math.max(0, index);
}
