import { expect, test } from "@playwright/test";

import {
	openEditor,
	openPanel,
	pdfPages,
	pickFiles,
	placeFiles,
	printButton,
	slot,
	upload,
} from "./print-helpers";

test.beforeEach(async ({ page }) => {
	await openEditor(page);
});

test("올린 이미지를 이름순으로 맞추고, 4장이면 소책자로 바로 놓는다", async ({
	page,
}) => {
	const dialog = await pickFiles(page, "10.png", "2.png", "1.png", "3.png");
	const order = dialog.getByRole("list", { name: "놓을 순서" });
	await expect(order.getByRole("listitem")).toContainText([
		"1.png",
		"2.png",
		"3.png",
		"10.png",
	]);
	await expect(dialog.getByRole("radio", { name: "소책자" })).toBeChecked();
	await placeFiles(dialog);
	await expect(slot(page, "1장 앞면 1번 칸")).toHaveAccessibleName(/10\.png$/u);
	await expect(slot(page, "1장 앞면 2번 칸")).toHaveAccessibleName(/ 1\.png$/u);
});

test("고른 순서로 되돌리거나 하나씩 옮긴 대로 놓는다", async ({ page }) => {
	const dialog = await pickFiles(page, "b.png", "c.png", "a.png");
	const items = dialog
		.getByRole("list", { name: "놓을 순서" })
		.getByRole("listitem");
	await dialog.getByRole("button", { name: "고른 순서" }).click();
	await expect(items).toContainText(["b.png", "c.png", "a.png"]);
	await dialog.getByRole("button", { name: "거꾸로" }).click();
	await expect(items).toContainText(["a.png", "c.png", "b.png"]);
	await dialog.getByRole("button", { name: "c.png 앞으로" }).click();
	await placeFiles(dialog);
	await expect(slot(page, "1장 1번 칸")).toHaveAccessibleName(/c\.png$/u);
	await expect(slot(page, "1장 2번 칸")).toHaveAccessibleName(/a\.png$/u);

	await page.getByRole("button", { name: "이름순" }).click();
	await expect(slot(page, "2장 1번 칸")).toHaveAccessibleName(/c\.png$/u);
	await expect(slot(page, "1장 2번 칸")).toHaveAccessibleName(/b\.png$/u);
});

test("올리는 창에서 가운데 여백을 정하면 그만큼 벌려 놓는다", async ({
	page,
}) => {
	const dialog = await pickFiles(page, "a.png", "b.png");
	const gap = dialog.getByLabel("가운데 여백", { exact: true });
	await gap.fill("8.5");
	await gap.press("Enter");
	await placeFiles(dialog);
	await openPanel(page, "여백");
	await expect(page.getByLabel("가운데 여백", { exact: true })).toHaveValue(
		"8.5",
	);
});

test("취소하면 아무것도 놓지 않고, 같은 파일을 다시 올릴 수 있다", async ({
	page,
}) => {
	const dialog = await pickFiles(page, "a.png", "b.png");
	await dialog.getByRole("button", { name: "취소" }).click();
	await expect(dialog).toBeHidden();
	await expect(page.getByText("아직 용지가 없습니다")).toBeVisible();
	await pickFiles(page, "a.png", "b.png");
	await expect(dialog).toBeVisible();
});

test("이미 놓은 이미지가 있으면 배치를 묻지 않고 이어서 놓는다", async ({
	page,
}) => {
	await upload(page, "a.png");
	const dialog = await pickFiles(page, "c.png", "b.png");
	await expect(dialog.getByRole("radiogroup")).toHaveCount(0);
	await placeFiles(dialog);
	await expect(printButton(page, 3)).toBeVisible();
	await expect(slot(page, "2장 1번 칸")).toHaveAccessibleName(/b\.png$/u);
});

test("놓는 법을 고르거나 숫자를 입력하는 동안의 되돌리기는 문서를 건드리지 않는다", async ({
	page,
}) => {
	await upload(page, "a.png");
	const dialog = await pickFiles(page, "b.png", "c.png");
	await page.keyboard.press("ControlOrMeta+z");
	await placeFiles(dialog);
	await expect(printButton(page, 3)).toBeVisible();

	await slot(page, "1장 1번 칸").click();
	const angle = page.getByLabel("각도", { exact: true });
	await angle.pressSequentially("30");
	await page.keyboard.press("ControlOrMeta+z");
	await expect(printButton(page, 3)).toBeVisible();
});

test("이어 올린 이미지는 놓일 면부터 미리 보인다", async ({ page }) => {
	const first = await pickFiles(page, "a.png", "b.png", "c.png");
	await placeFiles(first);
	const dialog = await pickFiles(page, "d.png", "e.png");
	const sheets = dialog
		.getByRole("list", { name: "미리보기" })
		.getByRole("listitem");
	await expect(sheets).toContainText(["2장", "3장"]);
});

test("소책자도 용지를 돌리면 위로 넘기는 세로 책이 된다", async ({ page }) => {
	const dialog = await pickFiles(page, "1.png", "2.png", "3.png", "4.png");
	await placeFiles(dialog);
	await page.getByRole("button", { name: "용지 돌리기" }).click();
	await openPanel(page, "용지");
	await expect(page.getByRole("radio", { name: "세로" })).toBeChecked();
	await expect(page.getByRole("note")).toContainText("짧은 쪽으로 넘기기");
	await expect(slot(page, "1장 앞면 1번 칸")).toHaveAccessibleName(/4\.png$/u);
	const [first, second] = await Promise.all([
		slot(page, "1장 앞면 1번 칸").boundingBox(),
		slot(page, "1장 앞면 2번 칸").boundingBox(),
	]);
	expect(second?.y).toBeGreaterThan(first?.y ?? Infinity);
	expect(second?.x).toBeCloseTo(first?.x ?? 0, 0);
	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(2);
	expect(Number(pdf.size?.height)).toBeGreaterThan(Number(pdf.size?.width));
});
