import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
	PNG_BASE64,
	chooseFiles,
	imageLeft,
	openEditor,
	openPanel,
	placeFiles,
	printButton,
	setValue,
	slot,
	upload,
} from "./print-helpers";

test.beforeEach(async ({ page }) => {
	await openEditor(page);
});

/** 모든 이미지의 맞춤을 고른다 */
async function chooseFit(page: Page, name: string) {
	await openPanel(page, "배치");
	await page
		.getByRole("radiogroup", { name: "모든 이미지 맞춤" })
		.getByRole("radio", { name })
		.click();
}

test("위치·각도·확대를 숫자로 넣고, 잘못된 값은 되돌린다", async ({ page }) => {
	await upload(page, "square.png");
	await slot(page, "1장 1번 칸").click();
	await setValue(page, "각도", "-12.5");
	await expect(page.getByLabel("각도", { exact: true })).toHaveValue("347.5");
	await setValue(page, "크기", "99999");
	await expect(page.getByLabel("크기", { exact: true })).toHaveValue("1000");
	await setValue(page, "크기", "abc");
	await expect(page.getByLabel("크기", { exact: true })).toHaveValue("1000");

	const offset = page.getByLabel("좌우 위치", { exact: true });
	await setValue(page, "좌우 위치", "3.5");
	await offset.press("ArrowUp");
	await offset.press("Alt+ArrowUp");
	await expect(offset).toHaveValue("4.1");
	await page.keyboard.press("ControlOrMeta+z");
	await expect(offset).toHaveValue("3.5");
});

test("입력하던 값은 다른 칸을 눌러도 원래 칸에 적용된다", async ({ page }) => {
	await upload(page, "square.png");
	await slot(page, "1장 1번 칸").click();
	await page.getByLabel("각도", { exact: true }).fill("30");
	await slot(page, "1장 2번 칸").click();
	await expect(page.getByLabel("각도", { exact: true })).toHaveValue("0");
	await slot(page, "1장 1번 칸").click();
	await expect(page.getByLabel("각도", { exact: true })).toHaveValue("30");
});

test("끌어서 옮긴 칸만 바뀌고, 한 번에 되돌리고 다시 실행한다", async ({
	page,
}) => {
	await upload(page, "square.png");
	await chooseFit(page, "꽉 채우기");
	const target = slot(page, "1장 1번 칸");
	const start = await imageLeft(page, "1장 1번 칸");
	const other = await imageLeft(page, "1장 2번 칸");
	await target.hover();
	await page.mouse.down();
	const box = await target.boundingBox();
	const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
	const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
	await page.mouse.move(x + 10, y);
	await page.mouse.move(x + 20, y, { steps: 4 });
	await page.mouse.up();

	await expect(target).toHaveAttribute("aria-pressed", "true");
	expect(await imageLeft(page, "1장 1번 칸")).toBeCloseTo(start + 20, 0);
	expect(await imageLeft(page, "1장 2번 칸")).toBeCloseTo(other, 0);

	await page.keyboard.press("ControlOrMeta+z");
	expect(await imageLeft(page, "1장 1번 칸")).toBeCloseTo(start, 0);
	await page.getByRole("button", { name: "다시 실행" }).click();
	expect(await imageLeft(page, "1장 1번 칸")).toBeCloseTo(start + 20, 0);
});

test("키보드로 확대·이동·비우기를 하고 보관함에서 다시 놓는다", async ({
	page,
}) => {
	await upload(page, "square.png");
	const target = slot(page, "1장 1번 칸");
	await target.focus();
	await page.keyboard.press("Enter");
	await page.keyboard.press("+");
	await expect(page.getByLabel("크기", { exact: true })).toHaveValue("110");
	const before = await imageLeft(page, "1장 1번 칸");
	await page.keyboard.press("Shift+ArrowRight");
	expect(await imageLeft(page, "1장 1번 칸")).toBeGreaterThan(before);

	await page.keyboard.press("Delete");
	await expect(target).toHaveAccessibleName("1장 1번 칸, 비어 있음");
	await page.getByRole("button", { name: "square.png 칸에 놓기" }).click();
	await expect(target).toHaveAccessibleName("1장 1번 칸, square.png");
});

test("보관함 이미지를 끌어 다른 칸에 놓는다", async ({ page }) => {
	// 누른 채로 화면이 스크롤되면 Chromium이 끌기를 시작하지 않는다. 두 자리가 함께 보이게 한다
	await page.setViewportSize({ width: 1280, height: 1100 });
	await upload(page, "a.png", "b.png");
	await page
		.getByRole("button", { name: "b.png 칸에 놓기" })
		.dragTo(slot(page, "1장 2번 칸"));
	await expect(slot(page, "1장 2번 칸")).toHaveAccessibleName(
		"1장 2번 칸, b.png",
	);
	await expect(slot(page, "1장 1번 칸")).toHaveAccessibleName(
		"1장 1번 칸, a.png",
	);
});

test("보관함 안에서 끌어 차례를 바꾸고, 양면이면 종이 수를 앞뒤로 센다", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 1100 });
	await upload(page, "a.png", "b.png");
	await page
		.getByRole("button", { name: "b.png 칸에 놓기" })
		.dragTo(page.getByRole("button", { name: "a.png 칸에 놓기" }));
	await expect(slot(page, "1장 1번 칸")).toHaveAccessibleName(/b\.png$/u);
	await expect(printButton(page, 2)).toBeVisible();
	await openPanel(page, "용지");
	await page.getByRole("radio", { name: "양면" }).click();
	await expect(printButton(page, 1)).toBeVisible();
	await expect(slot(page, "1장 뒷면 1번 칸")).toHaveAccessibleName(/a\.png$/u);
});

test("한 이미지의 편집을 모두에게 쓰고, 맞춤은 한 번에 바꾼다", async ({
	page,
}) => {
	await upload(page, "a.png", "b.png");
	await slot(page, "1장 1번 칸").click();
	await page.getByRole("button", { name: "좌우 뒤집기" }).click();
	await page.getByRole("button", { name: "모든 이미지에 같은 편집" }).click();
	await expect(slot(page, "2장 2번 칸").locator("img")).toHaveAttribute(
		"style",
		/scaleX\(-1\)/u,
	);
	await page
		.getByRole("radiogroup", { name: "맞춤", exact: true })
		.getByRole("radio", { name: "꽉 채우기" })
		.click();
	await openPanel(page, "배치");
	const all = page.getByRole("radiogroup", { name: "모든 이미지 맞춤" });
	await expect(all.getByRole("radio", { checked: true })).toHaveCount(0);
	await all.getByRole("radio", { name: "전체 보이기" }).click();
	await expect(all.getByRole("radio", { checked: true })).toHaveCount(1);
});

test("이미지를 모두 빼고 되돌린다", async ({ page }) => {
	await upload(page, "a.png", "b.png");
	await page.getByRole("button", { name: "모두 빼기" }).click();
	await expect(page.getByText("아직 용지가 없습니다")).toBeVisible();
	await page.getByRole("button", { name: "되돌리기" }).click();
	await expect(printButton(page, 2)).toBeVisible();
	await expect
		.poll(() =>
			slot(page, "1장 1번 칸")
				.locator("img")
				.evaluate((image: HTMLImageElement) => image.naturalWidth),
		)
		.toBe(1);
});

test("새로고침해도 이미지와 편집이 그대로 남는다", async ({ page }) => {
	await upload(page, "square.png");
	await slot(page, "1장 1번 칸").click();
	await page.getByRole("button", { name: "90° 돌리기" }).click();
	await expect(page.getByText("이 기기에 저장됨")).toBeVisible();

	await page.reload();
	const restored = slot(page, "1장 1번 칸").locator("img");
	await expect(restored).toHaveAttribute("style", /rotate\(90deg\)/u);
	await expect
		.poll(() =>
			restored.evaluate((image: HTMLImageElement) => image.naturalWidth),
		)
		.toBe(1);
});

test("그릴 수 없는 파일은 이름과 함께 알린다", async ({ page }) => {
	await chooseFiles(page, {
		buffer: Buffer.from("not an image"),
		mimeType: "image/png",
		name: "broken.png",
	});
	await expect(page.getByRole("alert")).toContainText("broken.png");
	await expect(
		page.getByRole("button", { name: "인쇄하기", exact: true }),
	).toBeDisabled();
});

test("설정은 어느 탭이든 화면 안에 카드 전체가 보인다", async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	await upload(page, "square.png");
	await slot(page, "1장 1번 칸").click();
	const card = page.locator("[data-slot=tabs]");
	for (const name of ["편집", "배치", "여백", "용지"]) {
		// oxlint-disable-next-line no-await-in-loop -- 탭은 차례로 눌러야 한다
		await openPanel(page, name);
		// oxlint-disable-next-line no-await-in-loop -- 누른 뒤의 자리를 잰다
		await expect(card).toBeInViewport({ ratio: 1 });
	}
});

test("창에 끌어다 놓거나 붙여넣은 이미지를 받고, 이미지가 아니면 알린다", async ({
	page,
}) => {
	const send = async (
		type: "drop" | "paste",
		name: string,
		mime: string,
		data = PNG_BASE64,
	) =>
		await page.evaluate(
			([kind, fileName, fileType, content]) => {
				const bytes = Uint8Array.from(
					atob(content),
					(char) => char.codePointAt(0) ?? 0,
				);
				const transfer = new DataTransfer();
				transfer.items.add(new File([bytes], fileName, { type: fileType }));
				const options = { bubbles: true, cancelable: true };
				document.body.dispatchEvent(
					kind === "drop"
						? new DragEvent("drop", { ...options, dataTransfer: transfer })
						: new ClipboardEvent("paste", {
								...options,
								clipboardData: transfer,
							}),
				);
			},
			[type, name, mime, data] as const,
		);
	await send("drop", "dropped.png", "image/png");
	await placeFiles(page.getByRole("dialog", { name: "이미지 1장 놓기" }));
	await expect(slot(page, "1장 1번 칸")).toHaveAccessibleName(/dropped\.png$/u);
	await send("paste", "pasted.png", "image/png");
	await expect(slot(page, "2장 1번 칸")).toHaveAccessibleName(/pasted\.png$/u);
	await send("drop", "memo.txt", "text/plain", btoa("memo"));
	await expect(page.getByRole("alert")).toContainText("memo.txt");
	await expect(printButton(page, 2)).toBeVisible();
});
