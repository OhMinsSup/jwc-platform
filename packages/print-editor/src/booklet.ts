import type { Paper, Placement, Sheet } from "./document";

/** 반으로 접는 용지의 나눔. 가로는 옆으로, 세로는 달력처럼 위로 넘기는 책이 된다 */
export const BOOKLET_GRIDS = {
	landscape: { columns: 2, rows: 1 },
	portrait: { columns: 1, rows: 2 },
} as const satisfies Record<Paper["orientation"], Partial<Paper>>;

/** 종이 한 장의 앞뒤에 놓이는 쪽 수 */
export const PAGES_PER_LEAF = 4;

export function fitsBooklet(paper: Paper): boolean {
	const { columns, rows } = BOOKLET_GRIDS[paper.orientation];
	return paper.columns === columns && paper.rows === rows;
}

/** 접는 선이 쪽 사이에 오도록, 접는 선을 마주 보는 두 여백을 큰 쪽으로 같게 한다 */
export function foldedInHalf(paper: Paper): Paper {
	const { bottom, left, right, top } = paper.margin;
	const side = Math.max(left, right);
	const end = Math.max(top, bottom);
	const margin =
		paper.orientation === "landscape"
			? { bottom, left: side, right: side, top }
			: { bottom: end, left, right, top: end };
	return { ...paper, margin };
}

/**
 * 겹쳐 접으면 차례가 맞는 면의 목록(앞면, 뒷면, 앞면 …). 바깥 종이부터이고 모자란 쪽은 비운다.
 * 4쪽이면 앞면에 4·1쪽, 뒷면에 2·3쪽이 놓인다. 세로 용지면 왼쪽 자리가 위쪽이 된다.
 */
export function bookletSides(pages: readonly Placement[]): Sheet["slots"][] {
	const leaves = Math.ceil(pages.length / PAGES_PER_LEAF);
	const last = leaves * PAGES_PER_LEAF - 1;
	return Array.from({ length: leaves * 2 }, (_, side) => {
		const near = pages[side] ?? null;
		const far = pages[last - side] ?? null;
		return side % 2 === 0 ? [far, near] : [near, far];
	});
}
