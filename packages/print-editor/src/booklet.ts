import type { Paper, Placement, Sheet } from "./document";

/** 반으로 접는 소책자의 용지. 한 면에 두 쪽이 나란히 놓인다 */
export const BOOKLET_GRID = {
	columns: 2,
	orientation: "landscape",
	rows: 1,
} as const satisfies Partial<Paper>;

/** 종이 한 장의 앞뒤에 놓이는 쪽 수 */
const PAGES_PER_LEAF = 4;

export function fitsBooklet(paper: Paper): boolean {
	return (
		paper.columns === BOOKLET_GRID.columns &&
		paper.orientation === BOOKLET_GRID.orientation &&
		paper.rows === BOOKLET_GRID.rows
	);
}

/**
 * 겹쳐 접으면 차례가 맞는 면의 목록(앞면, 뒷면, 앞면 …). 바깥 종이부터이고 모자란 쪽은 비운다.
 * 4쪽이면 앞면에 4·1쪽, 뒷면에 2·3쪽이 놓인다.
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
