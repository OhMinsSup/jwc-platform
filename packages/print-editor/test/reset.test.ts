import { describe, expect, it } from "vite-plus/test";

import { EMPTY_DOCUMENT, placementAt } from "../src/document";
import {
	addImages,
	arrangeAll,
	changePaper,
	changePlacement,
} from "../src/edits";
import { importImages } from "../src/import";
import {
	resetLayout,
	resetMargins,
	resetPaper,
	resetPlacement,
} from "../src/reset";

const TALL = { height: 2, width: 1 };

function images(count: number, size = TALL) {
	return Array.from({ length: count }, (_, index) => ({
		...size,
		id: String(index),
		name: `${index}.png`,
	}));
}

const made = addImages(EMPTY_DOCUMENT, images(2));
const at = { sheetId: made.sheets[0]?.id ?? -1, slot: 0 };

describe("처음 값으로 되돌리기", () => {
	it("이미 처음 값이면 받은 문서를 그대로 돌려준다", () => {
		for (const reset of [resetLayout, resetMargins, resetPaper]) {
			expect(reset(made)).toBe(made);
		}
		expect(resetPlacement(made, at)).toBe(made);
	});

	it("여백과 간격만 되돌리고 다른 설정은 둔다", () => {
		const changed = changePaper(made, {
			gapX: 9,
			margin: { bottom: 1, left: 2, right: 3, top: 4 },
			size: "A5",
		});
		expect(resetMargins(changed).paper).toStrictEqual({
			...EMPTY_DOCUMENT.paper,
			size: "A5",
		});
	});

	it("칸 수와 맞춤을 되돌리되 놓는 방식과 용지 방향은 둔다", () => {
		const tall = changePaper(arrangeAll(made, "sequence"), {
			columns: 2,
			orientation: "portrait",
			rows: 3,
		});
		const reset = resetLayout({ ...tall, fit: "cover" });
		expect(reset).toMatchObject({
			arrange: "sequence",
			fit: "contain",
			paper: { columns: 1, orientation: "portrait", rows: 2 },
		});
	});

	it("한 칸을 크게 키워 둔 것은 배치 초기화로 지우지 않는다", () => {
		const zoomed = changePlacement(made, at, (current) => ({
			...current,
			zoom: 2,
		}));
		expect(resetLayout(zoomed)).toBe(zoomed);
		expect(placementAt(resetPlacement(zoomed, at), at)?.zoom).toBe(1);
	});

	it("용지는 처음 올릴 때처럼 이미지가 덜 잘리는 방향으로 되돌린다", () => {
		const setup = {
			arrange: "sequence",
			gap: null,
			orientation: "auto",
		} as const;
		const wide = importImages(
			EMPTY_DOCUMENT,
			images(2, { height: 1, width: 2 }),
			setup,
		);
		expect(wide.paper.orientation).toBe("portrait");
		expect(resetPaper(wide)).toBe(wide);
		const changed = {
			...changePaper(wide, { size: "A3" }),
			duplex: true,
			guides: true,
			quality: "low" as const,
		};
		expect(resetPaper(changed)).toStrictEqual(wide);
	});
});
