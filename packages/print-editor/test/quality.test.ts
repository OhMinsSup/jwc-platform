import { describe, expect, it } from "vite-plus/test";

import { EMPTY_DOCUMENT } from "../src/document";
import type { PrintDocument, Quality } from "../src/document";
import { addImages, changePlacement, clearSlot } from "../src/edits";
import { dpiOf } from "../src/geometry";
import { slotSize } from "../src/paper";
import { renditionPlan } from "../src/quality";

const photo = { height: 8000, id: "photo", name: "photo.jpg", width: 6000 };
const made = addImages(EMPTY_DOCUMENT, [photo]);

function planned(quality: Quality, document: PrintDocument = made) {
	return renditionPlan({ ...document, quality }).get(photo.id);
}

describe("인쇄 화질", () => {
	it("원본이면 아무것도 줄이지 않는다", () => {
		expect(planned("original")).toBeUndefined();
	});

	it.each([
		["high", 300],
		["medium", 200],
		["low", 150],
	] as const)("%s은 종이에서 %idpi 이상을 지킨다", (quality, dpi) => {
		const rendition = planned(quality);
		const placement = made.sheets[0]?.slots[0];
		const spot = { frame: slotSize(made.paper), image: photo };
		const width = rendition?.width ?? 0;
		const printed = placement
			? dpiOf(placement, spot) * (width / photo.width)
			: 0;
		expect(printed).toBeGreaterThanOrEqual(dpi);
		expect(printed).toBeLessThan(dpi + 25);
		expect(rendition?.height).toBe(Math.round((width * 4) / 3));
	});

	it("작은 이미지는 키우지 않고 원본을 쓴다", () => {
		const small = { ...photo, height: 800, width: 600 };
		expect(renditionPlan(addImages(EMPTY_DOCUMENT, [small])).size).toBe(0);
	});

	it("같은 이미지를 여러 칸에 놓았으면 가장 크게 찍히는 칸에 맞춘다", () => {
		const at = { sheetId: made.sheets[0]?.id ?? -1, slot: 1 };
		const zoomed = changePlacement(made, at, (current) => ({
			...current,
			zoom: 2,
		}));
		expect(planned("low", zoomed)?.width).toBeGreaterThan(
			(planned("low")?.width ?? 0) * 1.8,
		);
		const other = { ...at, slot: 0 };
		const empty = clearSlot(clearSlot(made, at), other);
		expect(planned("low", empty)).toBeUndefined();
	});
});
