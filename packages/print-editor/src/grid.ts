import type { Paper } from "./document";

/** 한 면을 자주 쓰는 개수로 나누는 표 (용지를 가로로 놓았을 때) */
const LANDSCAPE_GRIDS = [
	{ columns: 1, rows: 1 },
	{ columns: 2, rows: 1 },
	{ columns: 2, rows: 2 },
	{ columns: 3, rows: 2 },
	{ columns: 4, rows: 2 },
	{ columns: 3, rows: 3 },
] as const;

type Grid = Pick<Paper, "columns" | "rows">;

/** 용지 방향에 맞춘 나눔. 세로로 놓으면 가로·세로 칸 수를 맞바꾼다 */
export function gridChoices(orientation: Paper["orientation"]): Grid[] {
	return LANDSCAPE_GRIDS.map(({ columns, rows }) =>
		orientation === "landscape"
			? { columns, rows }
			: { columns: rows, rows: columns },
	);
}
