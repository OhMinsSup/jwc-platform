import { describe, expect, it } from "vite-plus/test";

import { EMPTY_DOCUMENT } from "../src/document";
import type { PrintDocument } from "../src/document";
import { fitAll } from "../src/edit-all";
import { addImages, changePaper } from "../src/edits";
import { reachesPaperEdge, withSafeMargin } from "../src/printable";

/** A5와 같은 비율이라 여백이 없으면 칸을 꽉 채우는 쪽 */
const page = { height: 2100, id: "page", name: "page.png", width: 1485 };
const banner = { height: 300, id: "banner", name: "banner.png", width: 2000 };
const made = addImages(EMPTY_DOCUMENT, [page]);

function margins(document: PrintDocument, value: number): PrintDocument {
	return changePaper(document, {
		margin: { bottom: value, left: value, right: value, top: value },
	});
}

describe("프린터가 찍는 자리", () => {
	it("처음 값 그대로면 프린터가 못 찍는 자리로 나가지 않는다", () => {
		expect(reachesPaperEdge(made)).toBe(false);
	});

	it("여백이 없으면 전체 보이기여도 가장자리가 잘린다고 본다", () => {
		expect(reachesPaperEdge(margins(made, 0))).toBe(true);
		expect(reachesPaperEdge(margins(made, 4.5))).toBe(true);
	});

	it("칸이 종이 끝에 닿아도 이미지가 닿지 않으면 잘리지 않는다", () => {
		const column = changePaper(addImages(EMPTY_DOCUMENT, [banner]), {
			columns: 1,
			margin: { bottom: 0, left: 5, right: 5, top: 0 },
		});
		expect(reachesPaperEdge(column)).toBe(false);
		expect(reachesPaperEdge(fitAll(column, "cover"))).toBe(true);
	});

	it("모자란 변만 넓히고, 넓힐 것이 없으면 그대로다", () => {
		const uneven = changePaper(made, {
			margin: { bottom: 0, left: 12, right: 2, top: 5 },
		});
		const safe = withSafeMargin(uneven);
		expect(safe.paper.margin).toStrictEqual({
			bottom: 5,
			left: 12,
			right: 5,
			top: 5,
		});
		expect(reachesPaperEdge(safe)).toBe(false);
		expect(withSafeMargin(safe)).toBe(safe);
	});
});
