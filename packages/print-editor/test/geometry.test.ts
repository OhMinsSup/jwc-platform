import { describe, expect, it } from "vite-plus/test";

import { EMPTY_DOCUMENT, newPlacement } from "../src/document";
import {
	adjusted,
	cropOf,
	dpiOf,
	dragged,
	fitted,
	movedBy,
	normalizedAngle,
	placedBox,
	printedBounds,
	printedSize,
} from "../src/geometry";
import { isPrintable, slotFrames, slotSize } from "../src/paper";

const A5 = { height: 210, width: 148.5 };
const poster = { frame: A5, image: { height: 2000, width: 1412 } };
const square = { frame: A5, image: { height: 1000, width: 1000 } };
const cover = newPlacement(0, "cover");
const contain = { ...cover, fit: "contain" } as const;
const paper = {
	...EMPTY_DOCUMENT.paper,
	margin: { bottom: 0, left: 0, right: 0, top: 0 },
};

describe("용지 나누기", () => {
	it("A4 가로 2칸은 여백 없이 용지를 반으로 나눈다", () => {
		expect(slotFrames(paper)).toStrictEqual([
			{ ...A5, left: 0, top: 0 },
			{ ...A5, left: 148.5, top: 0 },
		]);
	});

	it("변마다 다른 여백과 간격을 뺀 자리를 나눈다", () => {
		const frames = slotFrames({
			columns: 2,
			gapX: 4,
			gapY: 7,
			margin: { bottom: 10, left: 6, right: 0, top: 20 },
			orientation: "portrait",
			rows: 2,
			size: "A4",
		});
		expect(frames).toHaveLength(4);
		expect(frames[3]).toStrictEqual({
			height: 130,
			left: 110,
			top: 157,
			width: 100,
		});
	});

	it("칸이 10mm보다 작아지면 쓸 수 없는 용지다", () => {
		const wide = { ...paper, columns: 6, gapX: 50 };
		expect(slotSize(wide).width).toBeLessThan(10);
		expect(isPrintable(wide)).toBe(false);
		expect(isPrintable(paper)).toBe(true);
	});
});

describe("맞춤과 크기", () => {
	it("A4 비율 포스터는 거의 잘리지 않고 해상도를 알 수 있다", () => {
		const crop = cropOf(cover, poster);
		expect(crop.horizontal).toBe(0);
		expect(crop.vertical).toBeLessThan(0.002);
		expect(dpiOf(cover, poster)).toBeCloseTo(241.5, 0);
	});

	it("꽉 채우기는 넘치는 쪽을 자르고 전체 보이기는 자르지 않는다", () => {
		expect(cropOf(cover, square).horizontal).toBeCloseTo(1 - 148.5 / 210);
		expect(cropOf(contain, square)).toStrictEqual({
			horizontal: 0,
			vertical: 0,
		});
	});

	it("90도 돌리면 가로세로가 바뀐 크기로 맞춘다", () => {
		const wide = { frame: A5, image: { height: 1412, width: 2000 } };
		const crop = cropOf({ ...cover, rotation: 90 }, wide);
		expect(crop.horizontal).toBeCloseTo(0);
		expect(crop.vertical).toBeLessThan(0.002);
	});

	it("기울여도 꽉 채우기는 칸의 네 모서리를 모두 덮는다", () => {
		const { height, width } = printedSize({ ...cover, rotation: 30 }, square);
		const radians = Math.PI / 6;
		const reach = {
			x: (A5.width * Math.cos(radians) + A5.height * Math.sin(radians)) / 2,
			y: (A5.width * Math.sin(radians) + A5.height * Math.cos(radians)) / 2,
		};
		expect(width / 2).toBeGreaterThanOrEqual(reach.x - 1e-9);
		expect(height / 2).toBeGreaterThanOrEqual(reach.y - 1e-9);
	});

	it("각도를 0 이상 360 미만으로 바꾼다", () => {
		expect([-90, 360, 725.5].map(normalizedAngle)).toStrictEqual([270, 0, 5.5]);
	});
});

describe("움직이기", () => {
	it("끌면 끈 만큼 움직이고, 이미지 끝이 칸 끝에 닿으면 멈춘다", () => {
		expect(dragged(cover, { x: 10, y: 0 }, square).offsetX).toBeCloseTo(10);
		const end = dragged(cover, { x: 999, y: 999 }, square);
		const box = placedBox(end, square);
		expect(box.centerX - box.width / 2).toBeCloseTo(0);
		expect(end.offsetY).toBeCloseTo(0);
	});

	it("정확한 이동은 빈틈이 생겨도 막지 않고, 이어서 끌어도 제자리로 튀지 않는다", () => {
		const moved = movedBy(cover, { x: 0, y: 2.5 });
		expect(moved.offsetY).toBe(2.5);
		expect(dragged(moved, { x: 5, y: 1 }, square).offsetY).toBeCloseTo(2.5);
	});

	it("칸 밖으로 옮긴 이미지도 전체 보이기를 고르면 잘리지 않는다", () => {
		const outside = movedBy(cover, { x: 20, y: -30 });
		expect(cropOf(fitted(outside, "contain", square), square)).toStrictEqual({
			horizontal: 0,
			vertical: 0,
		});
		const resting = { ...contain, offsetY: -20 };
		expect(fitted(resting, "contain", square)).toStrictEqual(resting);
	});

	it("전체 보이기는 기울인 채 끌거나 끝에 붙인 채 기울여도 잘리지 않는다", () => {
		const wide = { frame: A5, image: { height: 1000, width: 2000 } };
		for (const spot of [square, wide]) {
			for (const rotation of [5, 30, 45, 90, 200]) {
				const tilted = adjusted(contain, { rotation }, spot);
				const pushed = dragged(tilted, { x: 999, y: -999 }, spot);
				const end = dragged(contain, { x: 999, y: 999 }, spot);
				const turned = adjusted(end, { rotation }, spot);
				for (const { horizontal, vertical } of [
					cropOf(pushed, spot),
					cropOf(turned, spot),
				]) {
					expect(horizontal).toBeCloseTo(0);
					expect(vertical).toBeCloseTo(0);
				}
			}
		}
	});

	it("기울인 전체 보이기도 칸에 남는 자리만큼은 움직인다", () => {
		const tilted = { ...contain, rotation: 30 };
		const box = printedBounds(tilted, square);
		const end = dragged(tilted, { x: 0, y: 999 }, square);
		expect(end.offsetX).toBeCloseTo(0);
		expect(end.offsetY).toBeCloseTo((A5.height - box.height) / 2);
	});

	it("축소하면 빈틈이 없던 배치만 칸 안으로 당긴다", () => {
		const zoomed = adjusted(cover, { zoom: 2 }, poster);
		const end = dragged(zoomed, { x: 999, y: 0 }, poster);
		expect(adjusted(end, { zoom: 1 }, poster).offsetX).toBeCloseTo(0);
		const outside = movedBy(cover, { x: 20, y: 0 });
		expect(adjusted(outside, { zoom: 1.1 }, poster).offsetX).toBe(20);
	});
});
