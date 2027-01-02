import type { Paper, PrintDocument, Sheet, SlotRef } from "./document";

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

/** 빈 쪽은 null */
export type Pages = Sheet["slots"];

/** 쪽이 놓이는 면과 칸. 앞 절반의 쪽은 앞에서부터, 뒤 절반은 뒤에서부터 같은 면을 나눠 쓴다 */
function spotOf(page: number, sides: number): { side: number; slot: number } {
	const near = page < sides;
	const side = near ? page : sides * 2 - 1 - page;
	return { side, slot: near === (side % 2 === 0) ? 1 : 0 };
}

/**
 * 겹쳐 접으면 차례가 맞는 면의 목록(앞면, 뒷면, 앞면 …). 바깥 종이부터이고 모자란 쪽은 비운다.
 * 4쪽이면 앞면에 4·1쪽, 뒷면에 2·3쪽이 놓인다. 세로 용지면 왼쪽 자리가 위쪽이 된다.
 */
export function bookletSides(pages: Pages): Sheet["slots"][] {
	const count = Math.ceil(pages.length / PAGES_PER_LEAF) * 2;
	const sides = Array.from({ length: count }, (): Sheet["slots"] => [
		null,
		null,
	]);
	for (const [page, placement] of pages.entries()) {
		const { side, slot } = spotOf(page, count);
		sides[side]?.splice(slot, 1, placement);
	}
	return sides;
}

/**
 * 면에 놓인 대로 읽은 쪽 차례. 이미지마다 한 쪽이므로 이미지 수보다 뒤에 있는 빈 쪽은
 * 종이를 맞추느라 남은 자리로 보고 뺀다.
 */
export function bookletPages({ images, sheets }: PrintDocument): Pages {
	const pages = Array.from({ length: sheets.length * 2 }, (_, page) => {
		const { side, slot } = spotOf(page, sheets.length);
		return sheets[side]?.slots[slot] ?? null;
	});
	const last = pages.findLastIndex((placement) => placement !== null);
	return pages.slice(0, Math.max(images.length, last + 1));
}

/** 쪽 차례로 첫 빈 쪽의 칸 */
export function firstEmptyPage({ sheets }: PrintDocument): SlotRef | null {
	for (let page = 0; page < sheets.length * 2; page += 1) {
		const { side, slot } = spotOf(page, sheets.length);
		const sheet = sheets[side];
		if (sheet?.slots[slot] === null) {
			return { sheetId: sheet.id, slot };
		}
	}
	return null;
}
