import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
	chooseFiles,
	imageLeft,
	openEditor,
	PNG_BASE64,
	printButton,
	slot,
	upload,
} from "./print-helpers";

/** 저장한 작업과 놓아둔 배치를 뜻하지 않게 잃지 않는지 본다 */

test.beforeEach(async ({ page }) => {
	await openEditor(page);
});

const undo = (page: Page) => page.getByRole("button", { name: "되돌리기" });

test("이미지를 여는 중에 떠나도 저장한 작업이 남는다", async ({ page }) => {
	await upload(page, "a.png", "b.png");
	await expect(page.getByText("이 기기에 저장됨")).toBeAttached();
	await page.evaluate(() => {
		window.Image = class extends Image {
			override async decode() {
				// oxlint-disable-next-line promise/avoid-new -- 큰 사진처럼 여는 데 시간이 걸리게 한다
				await new Promise((resolve) => {
					setTimeout(resolve, 500);
				});
				await super.decode();
			}
		};
	});
	await chooseFiles(page, {
		buffer: Buffer.from(PNG_BASE64, "base64"),
		mimeType: "image/png",
		name: "late.png",
	});
	await page.getByRole("link", { name: "Labs" }).first().click();
	await expect(page).toHaveURL(/\/lab$/u);
	await page.waitForTimeout(1200);
	await openEditor(page);
	await expect(printButton(page, 2)).toBeVisible();
	await expect(slot(page, "1장 1번 칸")).toHaveAccessibleName(/a\.png/u);
});

test("두 탭에서 열면 나중에 연 탭만 저장하고, 먼저 연 탭은 그렇다고 알린다", async ({
	context,
	page,
}) => {
	await upload(page, "a.png");
	await expect(page.getByText("이 기기에 저장됨")).toBeAttached();
	const second = await context.newPage();
	await openEditor(second);
	await expect(printButton(second, 1)).toBeVisible();
	await expect(
		page.getByText("다른 탭에서 열어 여기서는 저장하지 않습니다"),
	).toBeVisible();
	await page.getByRole("button", { name: "a.png 빼기" }).click();
	await page.waitForTimeout(600);
	await second.reload();
	await expect(printButton(second, 1)).toBeVisible();
});

test("Ctrl을 누른 휠 한 칸은 10%씩, 누르다 흔들린 마우스는 옮기지 않는다", async ({
	page,
}) => {
	await upload(page, "a.png");
	await slot(page, "1장 1번 칸").click();
	const zoom = page.getByLabel("크기", { exact: true });
	await page.keyboard.down("Control");
	await page.mouse.wheel(0, 120);
	await expect(zoom).toHaveValue("90");
	await page.mouse.wheel(0, -120);
	await page.keyboard.up("Control");
	await expect(zoom).toHaveValue("100");
	await undo(page).click();
	await undo(page).click();
	await expect(undo(page)).toBeDisabled();

	await upload(page, "b.png");
	const target = slot(page, "1장 1번 칸");
	const box = await target.boundingBox();
	const x = (box?.x ?? 0) + 40;
	const y = (box?.y ?? 0) + 40;
	const before = await imageLeft(page, "1장 1번 칸");
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x + 1, y + 2);
	await page.mouse.up();
	expect(await imageLeft(page, "1장 1번 칸")).toBe(before);
	await undo(page).click();
	await expect(undo(page)).toBeDisabled();
});
