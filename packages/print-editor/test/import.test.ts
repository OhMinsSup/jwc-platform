import { describe, expect, it } from "vite-plus/test";

import { EMPTY_DOCUMENT } from "../src/document";
import type { PrintDocument } from "../src/document";
import { changePlacement } from "../src/edits";
import { sortedByName, sortImagesByName } from "../src/image-order";
import { firstSheetFrom, importImages, suggestedArrange } from "../src/import";

const TALL = { height: 2, width: 1 };

function images(names: readonly string[], size = TALL) {
	return names.map((name) => ({ ...size, id: name, name }));
}

function placed(document: PrintDocument) {
	return document.sheets.map(({ slots }) =>
		slots.map((slot) => document.images[slot?.image ?? -1]?.id ?? "-"),
	);
}

const WIDE = { height: 1, width: 2 };
const AUTO = { arrange: "sequence", gap: null, orientation: "auto" } as const;

describe("올린 이미지 놓기", () => {
	it("이름 속 숫자를 값으로 견주고, 같은 이름은 고른 순서를 지킨다", () => {
		const named = [
			{ id: "c", name: "주보 10.png" },
			{ id: "a", name: "주보 2.png" },
			{ id: "b", name: "주보 2.png" },
			{ id: "d", name: "주보 1.png" },
		];
		expect(sortedByName(named).map(({ id }) => id)).toStrictEqual([
			"d",
			"a",
			"b",
			"c",
		]);
	});

	it("장수에 맞는 배치를 고른다", () => {
		expect([1, 2, 3, 4, 6, 8].map(suggestedArrange)).toStrictEqual([
			"repeat",
			"sequence",
			"sequence",
			"booklet",
			"sequence",
			"booklet",
		]);
	});

	it("방향이 자동이면 이미지가 덜 잘리는 쪽으로 용지를 돌린다", () => {
		const tall = importImages(EMPTY_DOCUMENT, images(["a", "b"]), AUTO);
		const wide = importImages(EMPTY_DOCUMENT, images(["a", "b"], WIDE), AUTO);
		const square = { height: 1, width: 1 };
		const same = importImages(EMPTY_DOCUMENT, images(["a"], square), AUTO);
		expect(tall.paper).toMatchObject({ columns: 2, orientation: "landscape" });
		expect(wide.paper).toMatchObject({ orientation: "portrait", rows: 2 });
		expect(same.paper.orientation).toBe("landscape");
		expect(placed(wide)).toStrictEqual([["a", "b"]]);
	});

	it("고른 방향은 이미지 모양보다 앞선다", () => {
		const made = importImages(EMPTY_DOCUMENT, images(["a", "b"], WIDE), {
			arrange: "sequence",
			gap: null,
			orientation: "landscape",
		});
		expect(made.paper.orientation).toBe("landscape");
	});

	it("정한 간격으로 벌리고, 칸이 너무 작아지면 지금 간격을 지킨다", () => {
		const spaced = importImages(EMPTY_DOCUMENT, images(["a", "b"], WIDE), {
			...AUTO,
			gap: 8,
		});
		expect(spaced.paper).toMatchObject({ gapY: 8, rows: 2 });
		const narrow = {
			...EMPTY_DOCUMENT,
			paper: { ...EMPTY_DOCUMENT.paper, columns: 8, gapX: 3 },
		};
		const kept = importImages(narrow, images(["a"]), { ...AUTO, gap: 50 });
		expect(kept.paper.gapX).toBe(3);
	});

	it("이미 놓인 것이 있으면 용지와 배치를 바꾸지 않고 잇는다", () => {
		const first = importImages(EMPTY_DOCUMENT, images(["a", "b"]), AUTO);
		const more = importImages(first, images(["c"], WIDE), {
			arrange: "booklet",
			gap: 8,
			orientation: "portrait",
		});
		expect(more.paper).toBe(first.paper);
		expect(placed(more)).toStrictEqual([
			["a", "b"],
			["c", "-"],
		]);
	});

	it("새로 올린 이미지가 처음 놓인 장을 찾는다", () => {
		const first = importImages(EMPTY_DOCUMENT, images(["a", "b", "c"]), AUTO);
		const more = importImages(first, images(["d", "e"]), AUTO);
		expect(placed(more)).toStrictEqual([
			["a", "b"],
			["c", "d"],
			["e", "-"],
		]);
		expect(firstSheetFrom(more, 3)).toBe(1);
		expect(firstSheetFrom(more, 0)).toBe(0);
	});

	it("이름순으로 정렬해도 편집은 이미지를 따라간다", () => {
		const made = importImages(EMPTY_DOCUMENT, images(["2", "1"]), AUTO);
		const at = { sheetId: made.sheets[0]?.id ?? -1, slot: 0 };
		const edited = changePlacement(made, at, (current) => ({
			...current,
			zoom: 2,
		}));
		const sorted = sortImagesByName(edited);
		expect(placed(sorted)).toStrictEqual([["1", "2"]]);
		expect(sorted.sheets[0]?.slots.map((slot) => slot?.zoom)).toStrictEqual([
			1, 2,
		]);
		expect(sortImagesByName(sorted)).toBe(sorted);
	});
});
