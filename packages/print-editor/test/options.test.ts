import { describe, expect, it } from "vite-plus/test";

import { documentSchema, EMPTY_DOCUMENT, newPlacement } from "../src/document";
import type { PrintDocument } from "../src/document";
import {
	commonFit,
	copyEditToAll,
	fitAll,
	removeAllImages,
} from "../src/edit-all";
import {
	addImages,
	arrangeAll,
	changePaper,
	changePlacement,
	turnPaper,
} from "../src/edits";
import { aligned, cropOf, pinched } from "../src/geometry";
import { gridChoices } from "../src/grid";
import { guideLines } from "../src/guides";
import { paperSize, slotFrames } from "../src/paper";

const { paper } = EMPTY_DOCUMENT;
const frame = { height: 210, width: 148.5 };
const wide = { frame, image: { height: 1000, width: 2000 } };
const cover = newPlacement(0, "cover");
const contain = newPlacement(0, "contain");

function images(...ids: string[]) {
	return ids.map((id) => ({ height: 2, id, name: `${id}.png`, width: 1 }));
}

const two = addImages(EMPTY_DOCUMENT, images("a", "b"));
const edgeToEdge = changePaper(two, {
	margin: { bottom: 0, left: 0, right: 0, top: 0 },
});

function firstSlot(document: PrintDocument) {
	return { sheetId: document.sheets[0]?.id ?? -1, slot: 0 };
}

function placements(document: PrintDocument) {
	return document.sheets.flatMap(({ slots }) =>
		slots.filter((slot) => slot !== null),
	);
}

describe("용지 크기와 나눔", () => {
	it("크기와 방향대로 mm를 돌려준다", () => {
		expect(paperSize({ orientation: "portrait", size: "A5" })).toStrictEqual({
			height: 210,
			width: 148,
		});
		expect(paperSize({ orientation: "landscape", size: "A3" })).toStrictEqual({
			height: 297,
			width: 420,
		});
	});

	it("크기 값이 없는 저장본은 A4로 읽는다", () => {
		const { size: _size, ...oldPaper } = paper;
		const {
			guides: _guides,
			quality: _quality,
			...oldDocument
		} = { ...EMPTY_DOCUMENT, paper: oldPaper };
		expect(documentSchema.parse(oldDocument)).toStrictEqual(EMPTY_DOCUMENT);
		const { fit: _fit, ...unfitted } = EMPTY_DOCUMENT;
		expect(documentSchema.parse(unfitted).fit).toBe("cover");
	});

	it("세로 용지는 가로·세로 칸 수를 맞바꾸고, 용지를 돌려도 같은 표에 있다", () => {
		const turned = turnPaper(
			changePaper(two, { columns: 4, rows: 2 }),
			"portrait",
		);
		const { columns, rows } = turned.paper;
		expect({ columns, rows }).toStrictEqual({ columns: 2, rows: 4 });
		expect(gridChoices("portrait")).toContainEqual({ columns, rows });
	});
});

describe("자르는 선과 접는 선", () => {
	it("붙은 칸은 한 줄, 벌어진 칸은 칸마다 선을 긋고 용지 가장자리는 뺀다", () => {
		expect(guideLines(edgeToEdge)).toStrictEqual({ x: [148.5], y: [] });
		const spaced = changePaper(two, {
			gapX: 7,
			margin: { bottom: 0, left: 10, right: 0, top: 5 },
		});
		expect(guideLines(spaced)).toStrictEqual({ x: [10, 150, 157], y: [5] });
	});

	it("소책자는 접는 선을 마주 보는 여백을 같게 해 한가운데를 접는다", () => {
		const booklet = changePaper(arrangeAll(two, "booklet"), {
			gapX: 8,
			margin: { bottom: 0, left: 20, right: 0, top: 0 },
		});
		expect(guideLines(booklet)).toStrictEqual({ x: [148.5], y: [] });
		const [near, far] = slotFrames(booklet.paper);
		expect((near?.left ?? 0) + (near?.width ?? 0)).toBe(148.5 - 4);
		expect(far?.left).toBe(148.5 + 4);
		const turned = turnPaper(
			changePaper(booklet, { margin: { ...booklet.paper.margin, top: 9 } }),
			"portrait",
		);
		expect(turned.paper.margin).toMatchObject({ bottom: 9, top: 9 });
	});
});

describe("정렬", () => {
	it("넘치는 이미지는 잘리는 쪽이, 작은 이미지는 놓이는 쪽이 바뀐다", () => {
		const left = aligned(cover, { x: -1 }, wide);
		expect(left.offsetX).toBeCloseTo((420 - 148.5) / 2);
		expect(left.offsetY).toBe(0);
		const top = aligned(contain, { y: -1 }, wide);
		expect(top.offsetY).toBeCloseTo((74.25 - 210) / 2);
		expect(cropOf(top, wide)).toStrictEqual({ horizontal: 0, vertical: 0 });
		expect(aligned(left, { x: 0 }, wide).offsetX).toBe(0);
	});
});

describe("두 손가락", () => {
	const still = { focus: { x: 0, y: 0 }, move: { x: 0, y: 0 }, scale: 1 };

	it("손가락 아래의 그림이 제자리에 있게 키운다", () => {
		const focus = { x: 30, y: -40 };
		const grown = pinched(cover, { ...still, focus, scale: 2 }, wide);
		expect(grown.zoom).toBe(2);
		expect(grown.offsetX).toBeCloseTo(-30);
		expect(grown.offsetY).toBeCloseTo(40);
	});

	it("빈틈이 생길 만큼은 옮기지 않고 배율은 범위 안에 둔다", () => {
		const moved = pinched(cover, { ...still, move: { x: 999, y: 999 } }, wide);
		expect(moved.offsetX).toBeCloseTo((420 - 148.5) / 2);
		expect(moved.offsetY).toBeCloseTo(0);
		expect(pinched(cover, { ...still, scale: 99 }, wide).zoom).toBe(10);
	});
});

describe("모든 이미지에 쓰기", () => {
	it("맞춤을 한꺼번에 바꾸고, 새로 올린 이미지도 따른다", () => {
		const fitted = fitAll(two, "contain");
		expect(commonFit(fitted)).toBe("contain");
		const more = addImages(fitted, images("c"));
		expect(commonFit(more)).toBe("contain");
		expect(commonFit(arrangeAll(more, "booklet"))).toBe("contain");
	});

	it("한 칸만 다르면 섞인 것으로 본다", () => {
		const mixed = changePlacement(two, firstSlot(two), (placement) => ({
			...placement,
			fit: "cover",
		}));
		expect(commonFit(mixed)).toBeNull();
		expect(commonFit(EMPTY_DOCUMENT)).toBe("contain");
	});

	it("한 칸의 편집을 옮겨도 이미지는 바뀌지 않는다", () => {
		const edited = changePlacement(two, firstSlot(two), (placement) => ({
			...placement,
			mirrored: true,
			rotation: 90,
			zoom: 1.5,
		}));
		const copied = placements(copyEditToAll(edited, firstSlot(edited)));
		expect(copied.map(({ image }) => image)).toStrictEqual([0, 0, 1, 1]);
		for (const placement of copied) {
			expect(placement).toMatchObject({
				mirrored: true,
				rotation: 90,
				zoom: 1.5,
			});
		}
	});

	it("모두 빼도 용지 설정은 남고, 뺄 것이 없으면 그대로다", () => {
		const emptied = removeAllImages(changePaper(two, { gapX: 3 }));
		expect(emptied).toMatchObject({ images: [], sheets: [] });
		expect(emptied.paper.gapX).toBe(3);
		expect(removeAllImages(EMPTY_DOCUMENT)).toBe(EMPTY_DOCUMENT);
	});
});
