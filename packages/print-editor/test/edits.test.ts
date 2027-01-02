import { describe, expect, it } from "vite-plus/test";

import { documentSchema, EMPTY_DOCUMENT, placementAt } from "../src/document";
import type { PrintDocument } from "../src/document";
import { copyEditToAll, fitAll } from "../src/edit-all";
import {
	addImages,
	addSheet,
	arrangeAll,
	changePaper,
	changePlacement,
	clearSlot,
	fillSheet,
	placeImage,
	removeImage,
	turnPaper,
} from "../src/edits";
import { commit, createHistory, redo, undo } from "../src/history";
import { duplicateSheet, moveSheet, removeSheet } from "../src/sheet-edits";

function images(...ids: string[]) {
	return ids.map((id) => ({ height: 2, id, name: `${id}.png`, width: 1 }));
}

/** 장마다 칸에 놓인 이미지 id. 빈 칸은 "-" */
function layoutOf(document: PrintDocument): string[] {
	return document.sheets.map(({ slots }) =>
		slots.map((slot) => document.images[slot?.image ?? -1]?.id ?? "-").join(""),
	);
}

const repeated = addImages(EMPTY_DOCUMENT, images("a", "b"));
const sequence = addImages(
	{ ...EMPTY_DOCUMENT, arrange: "sequence" },
	images("a", "b", "c"),
);

describe("이미지 놓기", () => {
	it("같은 이미지로 채우기는 이미지마다 한 장, 차례대로는 빈 칸부터 채운다", () => {
		expect(layoutOf(repeated)).toStrictEqual(["aa", "bb"]);
		expect(layoutOf(sequence)).toStrictEqual(["ab", "c-"]);
		expect(layoutOf(addImages(sequence, images("d", "e")))).toStrictEqual([
			"ab",
			"cd",
			"e-",
		]);
	});

	it("차례대로는 앞 장부터 흩어진 빈 칸을 채우고 남은 것만 새 장에 놓는다", () => {
		const gapped = removeImage(sequence, 0);
		expect(
			layoutOf(addImages(gapped, images("d", "e", "f", "g", "h"))),
		).toStrictEqual(["db", "ce", "fg", "h-"]);
	});

	it("놓는 법을 바꾸면 모든 이미지를 다시 놓는다", () => {
		expect(layoutOf(arrangeAll(repeated, "sequence"))).toStrictEqual(["ab"]);
		expect(layoutOf(arrangeAll(sequence, "repeat"))).toStrictEqual([
			"aa",
			"bb",
			"cc",
		]);
	});

	it("고른 칸, 첫 빈 칸, 새 장 차례로 놓을 자리를 찾는다", () => {
		const [first] = sequence.sheets;
		const at = { sheetId: first?.id ?? 0, slot: 1 };
		expect(layoutOf(placeImage(sequence, 2, at))).toStrictEqual(["ac", "c-"]);
		const full = placeImage(sequence, 0, null);
		expect(layoutOf(full)).toStrictEqual(["ab", "ca"]);
		expect(layoutOf(placeImage(full, 1, null))).toStrictEqual([
			"ab",
			"ca",
			"b-",
		]);
	});

	it("이미지를 빼면 칸을 비우고, 빈 장이 되면 장도 없앤다", () => {
		expect(layoutOf(removeImage(repeated, 0))).toStrictEqual(["bb"]);
		expect(layoutOf(removeImage(sequence, 0))).toStrictEqual(["-b", "c-"]);
	});
});

describe("용지 바꾸기", () => {
	it("같은 이미지로 채운 장은 장수를 지킨다", () => {
		const four = changePaper(repeated, { rows: 2 });
		expect(layoutOf(four)).toStrictEqual(["aaaa", "bbbb"]);
		expect(layoutOf(changePaper(four, { columns: 1, rows: 1 }))).toStrictEqual([
			"a",
			"b",
		]);
	});

	it("섞인 장은 차례를 지켜 다시 채우고 이미지를 잃지 않는다", () => {
		expect(layoutOf(changePaper(sequence, { rows: 2 }))).toStrictEqual([
			"abc-",
		]);
		const one = changePaper(sequence, { columns: 1 });
		expect(layoutOf(one)).toStrictEqual(["a", "b", "c"]);
		expect(layoutOf(changePaper(one, { columns: 2 }))).toStrictEqual([
			"ab",
			"c-",
		]);
	});

	it("용지를 돌리면 칸 나눔도 돌고, 두 번 돌리면 그대로다", () => {
		const turned = turnPaper(repeated, "portrait");
		expect(turned.paper).toMatchObject({ columns: 1, rows: 2 });
		expect(layoutOf(turned)).toStrictEqual(["aa", "bb"]);
		expect(turnPaper(turned, "landscape").paper).toStrictEqual(repeated.paper);
		expect(turnPaper(repeated, "landscape")).toBe(repeated);
	});

	it("8줄 용지를 돌려도 칸 수 범위를 넘지 않는다", () => {
		const tall = changePaper(repeated, { columns: 1, rows: 8 });
		const turned = turnPaper(tall, "portrait");
		expect(documentSchema.safeParse(turned).success).toBe(true);
	});

	it("칸이 너무 작아지는 값은 받지 않는다", () => {
		const margin = { bottom: 50, left: 50, right: 50, top: 50 };
		const wide = changePaper(repeated, { columns: 6, gapX: 50 });
		expect(wide).toBe(repeated);
		expect(changePaper(repeated, { margin }).paper.margin).toBe(margin);
	});
});

describe("칸과 장 편집", () => {
	const at = { sheetId: repeated.sheets[0]?.id ?? 0, slot: 0 };
	const zoomed = changePlacement(repeated, at, (placement) => ({
		...placement,
		zoom: 2,
	}));

	it("고른 칸만 바뀌고, 모두 채우면 편집까지 복사한다", () => {
		const other = { ...at, slot: 1 };
		expect(placementAt(zoomed, at)?.zoom).toBe(2);
		expect(placementAt(zoomed, other)?.zoom).toBe(1);
		expect(placementAt(fillSheet(zoomed, at), other)?.zoom).toBe(2);
	});

	it("빈 칸이나 없는 칸을 고치면 문서를 그대로 돌려준다", () => {
		const cleared = clearSlot(repeated, at);
		expect(layoutOf(cleared)).toStrictEqual(["-a", "bb"]);
		expect(clearSlot(cleared, at)).toBe(cleared);
		expect(fillSheet(cleared, at)).toBe(cleared);
		expect(changePlacement(repeated, { sheetId: 99, slot: 0 }, (p) => p)).toBe(
			repeated,
		);
	});

	it("값이 그대로인 편집은 받은 문서와 장을 그대로 돌려준다", () => {
		const copied = (document: PrintDocument) =>
			changePlacement(document, at, (placement) => ({ ...placement }));
		expect(copied(repeated)).toBe(repeated);
		expect(fillSheet(repeated, at)).toBe(repeated);
		expect(copyEditToAll(repeated, at)).toBe(repeated);
		expect(fitAll(repeated, "contain")).toBe(repeated);
		expect(zoomed.sheets[1]).toBe(repeated.sheets[1]);
	});

	it("양면의 비워 둔 면은 이미지를 더하거나 개수를 바꿔도 남는다", () => {
		const [front, back] = repeated.sheets;
		const blank = addSheet({ ...repeated, duplex: true });
		const spaced = {
			...blank,
			sheets: [front, blank.sheets[2], back].filter(
				(sheet) => sheet !== undefined,
			),
		};
		expect(layoutOf(addImages(spaced, images("c")))).toStrictEqual([
			"aa",
			"--",
			"bb",
			"cc",
		]);
		expect(layoutOf(changePaper(spaced, { rows: 2 }))).toStrictEqual([
			"aaaa",
			"----",
			"bbbb",
		]);
	});

	it("용지를 돌렸다 되돌려도 칸 나눔이 그대로다", () => {
		const many = changePaper(sequence, { columns: 1, rows: 8 });
		const turned = turnPaper(many, "portrait");
		expect(turned.paper).toMatchObject({ columns: 8, rows: 1 });
		expect(turnPaper(turned, "landscape").paper).toStrictEqual(many.paper);
	});

	it("장을 복제·이동·삭제하고 id는 겹치지 않는다", () => {
		const copied = duplicateSheet(repeated, at.sheetId);
		expect(layoutOf(copied)).toStrictEqual(["aa", "aa", "bb"]);
		const added = addSheet(copied);
		expect(new Set(added.sheets.map(({ id }) => id)).size).toBe(4);
		expect(layoutOf(moveSheet(repeated, at.sheetId, 1))).toStrictEqual([
			"bb",
			"aa",
		]);
		expect(moveSheet(repeated, at.sheetId, -1)).toBe(repeated);
		expect(layoutOf(removeSheet(repeated, at.sheetId))).toStrictEqual(["bb"]);
	});
});

describe("되돌리기", () => {
	it("되돌리고 다시 실행하며, 새로 편집하면 다시 실행할 것이 사라진다", () => {
		const edited = commit(commit(createHistory("a"), "b"), "c");
		expect(undo(edited).present).toBe("b");
		expect(redo(undo(edited)).present).toBe("c");
		const branched = commit(undo(edited), "d");
		expect(redo(branched)).toBe(branched);
		expect(undo(createHistory("a")).present).toBe("a");
	});

	it("같은 묶음은 한 번에 되돌리고, 바뀐 것이 없으면 기록하지 않는다", () => {
		const start = createHistory(0);
		const dragged = commit(commit(start, 1, "drag:1"), 2, "drag:1");
		expect(undo(dragged).present).toBe(0);
		const again = commit(dragged, 3, "drag:2");
		expect(undo(again).present).toBe(2);
		expect(commit(start, 0)).toBe(start);
	});
});
