import { describe, expect, it } from "vite-plus/test";

import { documentSchema, EMPTY_DOCUMENT } from "../src/document";
import type { PrintDocument } from "../src/document";
import {
	addImages,
	addSheet,
	arrangeAll,
	changePaper,
	changePlacement,
	clearSlot,
	placeImage,
	removeImage,
	turnPaper,
} from "../src/edits";
import { guideLines } from "../src/guides";
import { moveImage } from "../src/image-order";
import {
	flipEdge,
	isDuplex,
	paperCount,
	printedSheets,
	sheetName,
} from "../src/printing";

function images(...ids: string[]) {
	return ids.map((id) => ({ height: 2, id, name: `${id}.png`, width: 1 }));
}

/** 면마다 칸에 놓인 이미지 id. 빈 칸은 "-" */
function layoutOf(document: PrintDocument): string[] {
	return document.sheets.map(({ slots }) =>
		slots.map((slot) => document.images[slot?.image ?? -1]?.id ?? "-").join(""),
	);
}

function zoomsOf(document: PrintDocument) {
	return document.sheets.map(({ slots }) => slots.map((slot) => slot?.zoom));
}

function zoomed(document: PrintDocument, sheet: number, slot: number) {
	const at = { sheetId: document.sheets[sheet]?.id ?? -1, slot };
	return changePlacement(document, at, (current) => ({ ...current, zoom: 2 }));
}

function clearPage(document: PrintDocument, sheet: number, slot: number) {
	const sheetId = document.sheets[sheet]?.id ?? -1;
	return clearSlot(document, { sheetId, slot });
}

const booklet = arrangeAll(
	addImages(EMPTY_DOCUMENT, images("1", "2", "3", "4")),
	"booklet",
);

describe("소책자", () => {
	it("4쪽은 앞면에 4·1쪽, 뒷면에 2·3쪽이 놓인다", () => {
		expect(layoutOf(booklet)).toStrictEqual(["41", "23"]);
		expect(paperCount(booklet)).toBe(1);
	});

	it("8쪽은 바깥 종이부터 놓고, 모자란 쪽은 비운다", () => {
		const eight = addImages(booklet, images("5", "6", "7", "8"));
		expect(layoutOf(eight)).toStrictEqual(["81", "27", "63", "45"]);
		expect(layoutOf(removeImage(eight, 7))).toStrictEqual([
			"-1",
			"27",
			"63",
			"45",
		]);
		expect(layoutOf(removeImage(booklet, 0))).toStrictEqual(["-2", "34"]);
	});

	it("세로 이미지는 가로 용지에 2칸으로 놓고, 나눔은 바꿀 수 없다", () => {
		const portrait = turnPaper(
			addImages(EMPTY_DOCUMENT, images("1")),
			"portrait",
		);
		const made = arrangeAll(portrait, "booklet");
		expect(made.paper).toMatchObject({
			columns: 2,
			orientation: "landscape",
			rows: 1,
		});
		expect(changePaper(made, { columns: 3 })).toBe(made);
		expect(changePaper(made, { gapX: 4 }).paper.gapX).toBe(4);
	});

	it("가로 이미지는 세로 용지에 위아래로 놓아 위로 넘기는 책이 된다", () => {
		const wide = images("1", "2", "3", "4").map((image) => ({
			...image,
			height: 1,
			width: 2,
		}));
		const made = arrangeAll(addImages(EMPTY_DOCUMENT, wide), "booklet");
		expect(made.paper).toMatchObject({
			columns: 1,
			orientation: "portrait",
			rows: 2,
		});
		expect(layoutOf(made)).toStrictEqual(["41", "23"]);
		expect(flipEdge(made)).toBe("short");
		expect(guideLines(made)).toStrictEqual({ x: [], y: [148.5] });
	});

	it("용지를 돌려도 쪽 순서와 가운데 간격이 그대로다", () => {
		const gapped = changePaper(booklet, { gapX: 6 });
		const turned = turnPaper(gapped, "portrait");
		expect(layoutOf(turned)).toStrictEqual(layoutOf(booklet));
		expect(turned.paper).toMatchObject({ columns: 1, gapX: 0, gapY: 6 });
		expect(turnPaper(turned, "landscape")).toStrictEqual(gapped);
	});

	it("쪽을 더해도 편집은 이미지에 남고, 빈 칸이 없으면 새 장을 만들지 않는다", () => {
		const edited = zoomed(booklet, 0, 1);
		const more = addImages(edited, images("5"));
		expect(layoutOf(more)).toStrictEqual(["-1", "2-", "-3", "45"]);
		expect(zoomsOf(more)[0]).toStrictEqual([undefined, 2]);
		expect(placeImage(booklet, 0, null)).toBe(booklet);
	});

	it("비운 쪽은 이미지를 더하거나 빼도 빈 채로 남는다", () => {
		const gap = clearPage(booklet, 1, 0);
		expect(layoutOf(gap)).toStrictEqual(["41", "-3"]);
		const more = addImages(gap, images("5"));
		expect(layoutOf(more)).toStrictEqual(["-1", "--", "-3", "45"]);
		expect(layoutOf(removeImage(more, 4))).toStrictEqual(["41", "-3"]);
		expect(layoutOf(removeImage(gap, 1))).toStrictEqual(["41", "-3"]);
		expect(layoutOf(removeImage(gap, 0))).toStrictEqual(["--", "34"]);
	});

	it("마지막 쪽을 비워도 더한 이미지는 그다음 쪽에 놓인다", () => {
		const open = clearPage(booklet, 0, 0);
		expect(layoutOf(addImages(open, images("5")))).toStrictEqual([
			"-1",
			"2-",
			"-3",
			"-5",
		]);
	});

	it("한 쪽에 다른 이미지를 놓은 것도 이미지를 더한 뒤에 남는다", () => {
		const at = { sheetId: booklet.sheets[1]?.id ?? -1, slot: 0 };
		const twice = placeImage(booklet, 0, at);
		expect(layoutOf(addImages(twice, images("5")))).toStrictEqual([
			"-1",
			"1-",
			"-3",
			"45",
		]);
	});

	it("칸을 정하지 않으면 쪽 차례로 첫 빈 쪽에 놓는다", () => {
		const five = addImages(booklet, images("5"));
		expect(layoutOf(placeImage(five, 0, null))).toStrictEqual([
			"-1",
			"2-",
			"13",
			"45",
		]);
	});
});

describe("이미지 차례", () => {
	it("차례를 옮기면 용지에 새 차례대로 들어간다", () => {
		expect(layoutOf(moveImage(booklet, 3, 0))).toStrictEqual(["34", "12"]);
		const repeated = addImages(EMPTY_DOCUMENT, images("a", "b", "c"));
		expect(layoutOf(moveImage(repeated, 0, 2))).toStrictEqual([
			"bb",
			"cc",
			"aa",
		]);
	});

	it("칸마다 한 편집은 이미지를 따라간다", () => {
		const edited = zoomed(addImages(EMPTY_DOCUMENT, images("a", "b")), 0, 1);
		const moved = moveImage(edited, 0, 1);
		expect(layoutOf(moved)).toStrictEqual(["bb", "aa"]);
		expect(zoomsOf(moved)).toStrictEqual([
			[1, 1],
			[1, 2],
		]);
		expect(moveImage(moved, 1, 0).sheets).toStrictEqual(edited.sheets);
	});

	it("용지에서 비운 이미지를 옮겨도 놓인 이미지가 사라지거나 비운 것이 돌아오지 않는다", () => {
		const gap = clearPage(booklet, 1, 0);
		const moved = moveImage(gap, 1, 3);
		expect(moved.images.map(({ id }) => id).join("")).toBe("1342");
		expect(layoutOf(moved)).toStrictEqual(["41", "-3"]);
		expect(layoutOf(moveImage(gap, 0, 2))).toStrictEqual(["43", "-1"]);
	});

	it("끝을 넘거나 제자리면 문서를 그대로 돌려준다", () => {
		expect(moveImage(booklet, 0, -1)).toBe(booklet);
		expect(moveImage(booklet, 3, 4)).toBe(booklet);
		expect(moveImage(booklet, 1, 1)).toBe(booklet);
	});
});

describe("양면", () => {
	const two = addImages(EMPTY_DOCUMENT, images("a", "b"));
	const duplex = { ...two, duplex: true };

	it("중간의 빈 면은 남기고 끝의 빈 면은 뺀다", () => {
		const sheetId = two.sheets[0]?.id ?? -1;
		const half = clearSlot(addSheet(duplex), { sheetId, slot: 0 });
		const gap = clearSlot(half, { sheetId, slot: 1 });
		expect(layoutOf(gap)).toStrictEqual(["--", "bb", "--"]);
		expect(printedSheets(gap)).toHaveLength(2);
		expect(printedSheets({ ...gap, duplex: false })).toHaveLength(1);
	});

	it("종이 수와 면 이름을 앞뒤로 센다", () => {
		expect(paperCount(two)).toBe(2);
		expect(paperCount(duplex)).toBe(1);
		expect(sheetName(3, true)).toBe("2장 뒷면");
		expect(sheetName(3, false)).toBe("4장");
		expect(isDuplex(booklet)).toBe(true);
	});

	it("양면 값이 없는 저장 문서는 단면으로 읽는다", () => {
		const { duplex: _, ...saved } = two;
		expect(documentSchema.parse(saved)).toStrictEqual(two);
	});
});
