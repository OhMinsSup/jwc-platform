import { EMPTY_DOCUMENT, newPlacement } from "./document";
import type { Paper, PrintDocument, SlotRef } from "./document";
import { commonFit, fitAll } from "./edit-all";
import { changePaper, changePlacement } from "./edits";
import { paperFor, turnedPaper } from "./orientation";

/**
 * 설정 묶음마다 처음 값으로 되돌리는 편집. 이미 처음 값이면 받은 문서를 그대로 돌려주어,
 * 화면은 그 참조로 초기화할 것이 있는지 안다.
 */

/** 이 방향의 용지에서 처음 값. 세로로 놓으면 칸 나눔도 돌아간다 */
export function initialPaper(orientation: Paper["orientation"]): Paper {
	return turnedPaper(EMPTY_DOCUMENT.paper, orientation);
}

/** 한 면의 칸 수와 맞춤. 놓는 방식은 바꾸면 모두 다시 놓이므로 그대로 둔다 */
export function resetLayout(document: PrintDocument): PrintDocument {
	const { columns, rows } = initialPaper(document.paper.orientation);
	const { fit } = EMPTY_DOCUMENT;
	const next = changePaper(document, { columns, rows });
	return next.fit === fit && commonFit(next) === fit ? next : fitAll(next, fit);
}

export function resetMargins(document: PrintDocument): PrintDocument {
	const { gapX, gapY, margin } = EMPTY_DOCUMENT.paper;
	return changePaper(document, { gapX, gapY, margin });
}

/** 용지 크기·방향·인쇄 면·점선·화질. 방향은 처음 올릴 때처럼 이미지가 덜 잘리는 쪽이다 */
export function resetPaper(document: PrintDocument): PrintDocument {
	const { duplex, guides, paper, quality } = EMPTY_DOCUMENT;
	const first = turnedPaper(
		{ ...document.paper, size: paper.size },
		paper.orientation,
	);
	const next = changePaper(document, paperFor(first, document.images));
	return next.duplex === duplex &&
		next.guides === guides &&
		next.quality === quality
		? next
		: { ...next, duplex, guides, quality };
}

/** 한 칸의 크기·위치·각도·뒤집기 */
export function resetPlacement(
	document: PrintDocument,
	at: SlotRef,
): PrintDocument {
	return changePlacement(document, at, ({ image }) =>
		newPlacement(image, document.fit),
	);
}
