import { describe, expect, it } from "vite-plus/test";

import {
	hasMoved,
	pinchOf,
} from "../src/features/widgets/ui/print/slot-pointers";

const BOX = { center: { x: 100, y: 50 }, mmPerPx: 0.5 };

describe("손가락 움직임", () => {
	it("누르다가 1~2px 흔들린 것은 옮기기로 보지 않는다", () => {
		const still = { id: 1, x: 100, y: 50 };
		const other = { id: 2, x: 130, y: 50 };
		const from = [still, other];
		expect(hasMoved(from, [{ ...still, x: 102, y: 51 }, other])).toBe(false);
		expect(hasMoved(from, [still, { ...other, y: 53 }])).toBe(true);
	});

	it("한 손가락은 옮기기만 한다", () => {
		const pinch = pinchOf(
			[{ id: 1, x: 100, y: 50 }],
			[{ id: 1, x: 120, y: 40 }],
			BOX,
		);
		expect(pinch).toStrictEqual({
			focus: { x: 0, y: 0 },
			move: { x: 10, y: -5 },
			scale: 1,
		});
	});

	it("두 손가락은 가운데를 기준으로 벌어진 만큼 키운다", () => {
		const pinch = pinchOf(
			[
				{ id: 1, x: 110, y: 50 },
				{ id: 2, x: 130, y: 50 },
			],
			[
				{ id: 1, x: 100, y: 50 },
				{ id: 2, x: 160, y: 50 },
			],
			BOX,
		);
		expect(pinch).toStrictEqual({
			focus: { x: 10, y: 0 },
			move: { x: 5, y: 0 },
			scale: 3,
		});
	});
});
