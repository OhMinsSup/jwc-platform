import type { ImageInfo, Paper } from "./document";
import { isPrintable, slotSize } from "./paper";

type Orientation = Paper["orientation"];

export function otherOrientation(orientation: Orientation): Orientation {
	return orientation === "landscape" ? "portrait" : "landscape";
}

/** 용지를 돌리면 칸 나눔과 간격도 함께 돌린다 (가로로 2칸 → 세로로 2칸) */
export function turnedPaper(paper: Paper, orientation: Orientation): Paper {
	const { columns, gapX, gapY, rows } = paper;
	return orientation === paper.orientation
		? paper
		: {
				...paper,
				columns: rows,
				gapX: gapY,
				gapY: gapX,
				orientation,
				rows: columns,
			};
}

/** 칸을 꽉 채울 때 이미지가 남는 비율의 합. 클수록 덜 잘린다 */
function keptArea(paper: Paper, images: readonly ImageInfo[]): number {
	const slot = slotSize(paper);
	const wanted = slot.width / slot.height;
	let kept = 0;
	for (const { height, width } of images) {
		const ratio = width / height / wanted;
		kept += Math.min(ratio, 1 / ratio);
	}
	return kept;
}

/** 이미지가 덜 잘리는 쪽으로 돌린 용지. 차이가 없거나 칸이 너무 작아지면 그대로 둔다 */
export function paperFor(paper: Paper, images: readonly ImageInfo[]): Paper {
	const turned = turnedPaper(paper, otherOrientation(paper.orientation));
	return isPrintable(turned) &&
		keptArea(turned, images) > keptArea(paper, images)
		? turned
		: paper;
}
