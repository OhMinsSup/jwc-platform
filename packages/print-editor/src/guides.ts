import type { PrintDocument } from "./document";
import { paperSize, slotSize } from "./paper";

/** 점선의 자리 (mm). x는 왼쪽에서, y는 위에서 */
export interface GuideLines {
	x: number[];
	y: number[];
}

/** 계산 오차로 보는 길이 (mm) */
const TOLERANCE = 0.001;

/** 칸마다 시작과 끝. 이웃한 칸이 붙어 있으면 한 줄, 용지 가장자리는 뺀다 */
function edges(
	{
		count,
		gap,
		size,
		start,
	}: Record<"count" | "gap" | "size" | "start", number>,
	paper: number,
): number[] {
	const found: number[] = [];
	for (let index = 0; index < count; index += 1) {
		const from = start + index * (size + gap);
		for (const edge of [from, from + size]) {
			const inside = edge > TOLERANCE && edge < paper - TOLERANCE;
			if (inside && edge - (found.at(-1) ?? 0) > TOLERANCE) {
				found.push(edge);
			}
		}
	}
	return found;
}

/** 소책자는 종이 한가운데의 접는 선, 그 밖에는 칸을 따라 자르는 선 */
export function guideLines({
	arrange,
	paper,
}: Pick<PrintDocument, "arrange" | "paper">): GuideLines {
	const { columns, gapX, gapY, margin, rows } = paper;
	const page = paperSize(paper);
	const slot = slotSize(paper);
	if (arrange === "booklet") {
		return paper.orientation === "landscape"
			? { x: [page.width / 2], y: [] }
			: { x: [], y: [page.height / 2] };
	}
	return {
		x: edges(
			{ count: columns, gap: gapX, size: slot.width, start: margin.left },
			page.width,
		),
		y: edges(
			{ count: rows, gap: gapY, size: slot.height, start: margin.top },
			page.height,
		),
	};
}
