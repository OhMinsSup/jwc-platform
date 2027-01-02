import { SAFE_MARGIN } from "./document";
import type { PrintDocument } from "./document";
import { changePaper } from "./edits";
import { printedBounds } from "./geometry";
import { paperSize, slotFrames } from "./paper";
import type { Frame } from "./paper";
import { printedSheets } from "./printing";

/** 계산 오차로 보는 길이 (mm) */
const TOLERANCE = 0.001;

/** 칸과 이미지가 겹치는 자리가 종이 가장자리에서 떨어진 가장 짧은 거리 (mm) */
function edgeDistance(
	frame: Frame,
	offset: { x: number; y: number },
	bounds: { height: number; width: number },
	page: { height: number; width: number },
): number {
	const spanX = (frame.width - bounds.width) / 2;
	const spanY = (frame.height - bounds.height) / 2;
	return Math.min(
		frame.left + Math.max(0, spanX + offset.x),
		page.width - frame.left - frame.width + Math.max(0, spanX - offset.x),
		frame.top + Math.max(0, spanY + offset.y),
		page.height - frame.top - frame.height + Math.max(0, spanY - offset.y),
	);
}

/** 프린터가 못 찍는 가장자리까지 이미지가 나갔는지. 화면에는 다 보여도 종이에서는 그만큼 잘린다 */
export function reachesPaperEdge(document: PrintDocument): boolean {
	const { images, paper } = document;
	const page = paperSize(paper);
	const frames = slotFrames(paper);
	return printedSheets(document).some(({ slots }) =>
		slots.some((placement, index) => {
			const frame = frames[index];
			const image = images[placement?.image ?? -1];
			if (!(placement && frame && image)) {
				return false;
			}
			const bounds = printedBounds(placement, { frame, image });
			const offset = { x: placement.offsetX, y: placement.offsetY };
			return (
				edgeDistance(frame, offset, bounds, page) < SAFE_MARGIN - TOLERANCE
			);
		}),
	);
}

/** 네 변을 프린터가 찍을 수 있는 데까지 비운다. 이미 더 넓은 변은 그대로 둔다 */
export function withSafeMargin(document: PrintDocument): PrintDocument {
	const { bottom, left, right, top } = document.paper.margin;
	return changePaper(document, {
		margin: {
			bottom: Math.max(bottom, SAFE_MARGIN),
			left: Math.max(left, SAFE_MARGIN),
			right: Math.max(right, SAFE_MARGIN),
			top: Math.max(top, SAFE_MARGIN),
		},
	});
}
