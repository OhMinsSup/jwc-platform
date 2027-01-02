import { expect, test } from "@playwright/test";

import {
	mm,
	openEditor,
	openPanel,
	pdfPages,
	placeFiles,
	pickFiles,
	printButton,
	printedSlots,
	setValue,
	slot,
	upload,
} from "./print-helpers";

/** A4 가로(mm)를 CSS px로 */
const A4_LANDSCAPE = { width: (297 / 25.4) * 96, height: (210 / 25.4) * 96 };

test.beforeEach(async ({ page }) => {
	await openEditor(page);
});

test("여백을 0으로 하면 A4 가로 한 장에 2개가 여백 없이 나온다", async ({
	page,
}) => {
	await upload(page, "poster.png");
	await expect(printButton(page, 1)).toBeVisible();
	await openPanel(page, "여백");
	await setValue(page, "네 변 여백", "0");

	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(1);
	expect(Number(pdf.size?.width)).toBeCloseTo((297 / 25.4) * 72, -0.5);
	expect(Number(pdf.size?.height)).toBeCloseTo((210 / 25.4) * 72, -0.5);

	await page.emulateMedia({ media: "print" });
	await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
	const printed = page.locator(".jwc-print-page > div");
	await expect(printed).toHaveCount(2);
	const boxes = await printed.evaluateAll((images) =>
		images.map((image) => {
			const { height, width, x, y } = image.getBoundingClientRect();
			return { height, width, x, y };
		}),
	);
	const half = A4_LANDSCAPE.width / 2;
	for (const [index, box] of boxes.entries()) {
		expect(box.x).toBeCloseTo(half * index, 0);
		expect(box.y).toBe(0);
		expect(box.width).toBeCloseTo(half, 0);
		expect(box.height).toBeCloseTo(A4_LANDSCAPE.height, 0);
	}
});

test("용지를 돌리고 칸을 늘리면 인쇄물도 세로 한 장이 된다", async ({
	page,
}) => {
	await upload(page, "poster.png");
	await openPanel(page, "용지");
	await page.getByRole("radio", { name: "세로" }).click();
	await openPanel(page, "배치");
	await page.getByRole("button", { name: "칸 수 직접 정하기" }).click();
	await expect(page.getByLabel("세로 칸 수", { exact: true })).toHaveValue("2");
	await setValue(page, "가로 칸 수", "2");
	await expect(slot(page, "1장 4번 칸")).toBeVisible();
	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(1);
	expect(Number(pdf.size?.height)).toBeGreaterThan(Number(pdf.size?.width));
});

test("여백과 간격을 소수 mm로 넣으면 인쇄 자리에 그대로 반영된다", async ({
	page,
}) => {
	await upload(page, "poster.png");
	await openPanel(page, "여백");
	await setValue(page, "네 변 여백", "4.5");
	await page.getByRole("button", { name: "변마다 다르게" }).click();
	await setValue(page, "왼쪽 여백", "12.25");
	await setValue(page, "가운데 여백", "9");
	await expect(page.getByLabel("네 변 여백", { exact: true })).toHaveAttribute(
		"placeholder",
		"섞임",
	);
	await page.emulateMedia({ media: "print" });
	const boxes = await printedSlots(page);
	expect(mm(boxes[0]?.left)).toBeCloseTo(12.25, 1);
	expect(mm(boxes[0]?.top)).toBeCloseTo(4.5, 1);
	expect(mm((boxes[1]?.left ?? 0) - (boxes[0]?.right ?? 0))).toBeCloseTo(9, 1);
	expect(mm(boxes[1]?.right)).toBeCloseTo(297 - 4.5, 1);
});

test("차례대로 놓고, 장을 더하고 빼면 인쇄 장수가 맞게 바뀐다", async ({
	page,
}) => {
	await upload(page, "a.png", "b.png", "c.png");
	await expect(printButton(page, 3)).toBeVisible();
	await page.getByRole("radio", { name: "순서대로" }).click();
	await expect(printButton(page, 2)).toBeVisible();

	await page.getByRole("button", { name: "빈 장 추가" }).click();
	await expect(slot(page, "3장 1번 칸")).toBeVisible();
	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(2);

	await page.getByRole("button", { name: "1장 삭제" }).click();
	await expect(printButton(page, 1)).toBeVisible();
});

test("4장을 소책자로 놓으면 양면 한 장이 되고, 차례를 바꾸면 쪽도 바뀐다", async ({
	page,
}) => {
	await upload(page, "1.png", "2.png", "3.png", "4.png");
	await page.getByRole("radio", { name: "소책자" }).click();
	await expect(
		page.getByRole("button", { name: "양면 1장 인쇄하기" }),
	).toBeVisible();
	await expect(page.getByRole("note")).toContainText("짧은 쪽으로 넘기기");
	await expect(slot(page, "1장 앞면 1번 칸")).toHaveAccessibleName(/4\.png$/u);
	await expect(slot(page, "1장 앞면 2번 칸")).toHaveAccessibleName(/1\.png$/u);
	await expect(slot(page, "1장 뒷면 1번 칸")).toHaveAccessibleName(/2\.png$/u);
	await expect(slot(page, "1장 뒷면 2번 칸")).toHaveAccessibleName(/3\.png$/u);
	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(2);

	await page.getByRole("button", { name: "1.png 뒤로" }).click();
	await expect(slot(page, "1장 앞면 2번 칸")).toHaveAccessibleName(/2\.png$/u);
	await expect(
		page.getByRole("button", { name: "2.png 앞으로" }),
	).toBeDisabled();
	await page.getByRole("button", { name: "되돌리기" }).click();
	await expect(slot(page, "1장 앞면 2번 칸")).toHaveAccessibleName(/1\.png$/u);
});

test("소책자에서 비운 쪽은 이미지를 더 올려도 비어 있다", async ({ page }) => {
	await upload(page, "1.png", "2.png", "3.png", "4.png");
	await page.getByRole("radio", { name: "소책자" }).click();
	await slot(page, "1장 뒷면 1번 칸").click();
	await page.getByRole("button", { name: "칸 비우기" }).click();
	await placeFiles(await pickFiles(page, "5.png", "6.png"));
	await expect(
		page.getByRole("button", { name: "양면 2장 인쇄하기" }),
	).toBeVisible();
	await expect(slot(page, "1장 뒷면 1번 칸")).toHaveAccessibleName(
		/비어 있음$/u,
	);
	await expect(slot(page, "1장 앞면 2번 칸")).toHaveAccessibleName(/1\.png$/u);
	await expect(slot(page, "2장 앞면 2번 칸")).toHaveAccessibleName(/3\.png$/u);
});

test("소책자의 가운데 여백은 앞뒤 면 모두 접는 자리를 사이에 두고 벌어진다", async ({
	page,
}) => {
	await upload(page, "1.png", "2.png", "3.png", "4.png");
	await page.getByRole("radio", { name: "소책자" }).click();
	await openPanel(page, "여백");
	await setValue(page, "가운데 여백", "8");
	await page.emulateMedia({ media: "print" });
	const boxes = await printedSlots(page);
	expect(boxes).toHaveLength(4);
	const fold = 297 / 2;
	for (const [index, box] of boxes.entries()) {
		if (index % 2 === 0) {
			expect(mm(box.right)).toBeCloseTo(fold - 4, 1);
		} else {
			expect(mm(box.left)).toBeCloseTo(fold + 4, 1);
		}
	}
});

test("용지 크기·개수·자르는 선을 고르면 인쇄물에 함께 나온다", async ({
	page,
}) => {
	await upload(page, "poster.png");
	await openPanel(page, "용지");
	await page.getByRole("radio", { name: "A5", exact: true }).click();
	await openPanel(page, "배치");
	await page.getByRole("radio", { name: "4", exact: true }).click();
	await expect(slot(page, "1장 4번 칸")).toBeVisible();
	await openPanel(page, "용지");
	await page.getByRole("switch", { name: "자르는 선 인쇄" }).click();
	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(1);
	expect(Number(pdf.size?.width)).toBeCloseTo((210 / 25.4) * 72, -0.5);
	await page.emulateMedia({ media: "print" });
	await expect(page.locator(".jwc-print-page > span")).toHaveCount(6);
});
