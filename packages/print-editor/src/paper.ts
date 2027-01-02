import type { Paper } from "./document";

/** 모든 길이는 mm. 화면과 인쇄물은 이 값을 비율로 바꿔 똑같이 그린다 */
export interface Size {
	height: number;
	width: number;
}

export interface Frame extends Size {
	left: number;
	top: number;
}

export const MM_PER_INCH = 25.4;
/** 계산 오차로 보는 길이 (mm) */
export const LENGTH_TOLERANCE = 0.001;

/** 이보다 작은 칸이 나오는 여백·간격은 받지 않는다 */
export const MIN_SLOT = 10;

/** 세로로 놓았을 때의 크기 */
const PAPER_SIZES: Record<Paper["size"], Size> = {
	A3: { height: 420, width: 297 },
	A4: { height: 297, width: 210 },
	A5: { height: 210, width: 148 },
	Letter: { height: 279.4, width: 215.9 },
};

export function paperSize({
	orientation,
	size,
}: Pick<Paper, "orientation" | "size">): Size {
	const { height, width } = PAPER_SIZES[size];
	return orientation === "portrait"
		? { height, width }
		: { height: width, width: height };
}

export function slotCount({ columns, rows }: Paper): number {
	return columns * rows;
}

/** 여백과 간격을 뺀 자리를 똑같이 나눈 칸 하나의 크기 */
export function slotSize(paper: Paper): Size {
	const { height, width } = paperSize(paper);
	const { columns, gapX, gapY, margin, rows } = paper;
	return {
		height: (height - margin.top - margin.bottom - gapY * (rows - 1)) / rows,
		width:
			(width - margin.left - margin.right - gapX * (columns - 1)) / columns,
	};
}

export function isPrintable(paper: Paper): boolean {
	const { height, width } = slotSize(paper);
	return height >= MIN_SLOT && width >= MIN_SLOT;
}

/** 칸의 자리. 왼쪽 위부터 줄 차례대로 */
export function slotFrames(paper: Paper): Frame[] {
	const size = slotSize(paper);
	const { columns, gapX, gapY, margin } = paper;
	return Array.from({ length: slotCount(paper) }, (_, index) => ({
		...size,
		left: margin.left + (index % columns) * (size.width + gapX),
		top: margin.top + Math.floor(index / columns) * (size.height + gapY),
	}));
}

const SIDES = ["bottom", "left", "right", "top"] as const;

export function samePaper(a: Paper, b: Paper): boolean {
	return (
		a.columns === b.columns &&
		a.rows === b.rows &&
		a.gapX === b.gapX &&
		a.gapY === b.gapY &&
		a.orientation === b.orientation &&
		a.size === b.size &&
		SIDES.every((side) => a.margin[side] === b.margin[side])
	);
}
