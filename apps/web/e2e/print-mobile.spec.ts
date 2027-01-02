import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { openEditor, slot, upload } from "./print-helpers";

test.use({
	hasTouch: true,
	isMobile: true,
	viewport: { height: 664, width: 390 },
});

function tab(page: Page, name: string) {
	return page
		.getByRole("navigation", { name: "편집 메뉴" })
		.getByRole("button", { name });
}

function firstSlot(page: Page) {
	return slot(page, "1장 1번 칸");
}

test.beforeEach(async ({ page }) => {
	await openEditor(page);
	await upload(page, "square.png");
	await expect(firstSlot(page)).toBeAttached();
});

test("아래 탭으로 설정을 하나씩 펼치고 접는다", async ({ page }) => {
	await expect(tab(page, "이미지")).toHaveAttribute("aria-expanded", "false");
	await tab(page, "이미지").tap();
	await expect(tab(page, "이미지")).toHaveAttribute("aria-expanded", "true");
	await tab(page, "용지").tap();
	await expect(tab(page, "이미지")).toHaveAttribute("aria-expanded", "false");
	await expect(page.getByRole("heading", { name: "용지" })).toBeVisible();
	await expect(
		page.getByRole("heading", { exact: true, name: "이미지" }),
	).toBeHidden();
	await page.getByRole("button", { name: "네 변 여백 늘리기" }).tap();
	await page.getByRole("button", { name: "네 변 여백 늘리기" }).tap();
	await expect(page.getByLabel("네 변 여백", { exact: true })).toHaveValue("2");
	await page.getByRole("button", { name: "용지 닫기" }).tap();
	await expect(page.getByRole("heading", { name: "용지" })).toBeHidden();
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - innerWidth,
	);
	expect(overflow).toBe(0);
});

test("칸을 누르면 편집이 열리고 패널이 칸을 가리지 않는다", async ({
	page,
}) => {
	await firstSlot(page).tap();
	const panel = page.getByRole("region", { name: "고른 이미지" });
	await expect(panel).toBeVisible();
	await expect
		.poll(async () => {
			const [slotBox, panelBox] = await Promise.all([
				firstSlot(page).boundingBox(),
				panel.boundingBox(),
			]);
			return (
				(panelBox?.y ?? 0) - (slotBox?.y ?? 0) - (slotBox?.height ?? Infinity)
			);
		})
		.toBeGreaterThanOrEqual(0);
});

test("두 손가락을 벌리면 이미지가 커지고 한 번에 되돌린다", async ({
	page,
}) => {
	await firstSlot(page).tap();
	const size = page.getByLabel("크기", { exact: true });
	await expect(size).toHaveValue("100");
	await page.waitForTimeout(100);
	const box = await firstSlot(page).boundingBox();
	const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
	const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
	const fingers = (spread: number) => [
		{ id: 0, x: x - spread, y },
		{ id: 1, x: x + spread, y },
	];
	const client = await page.context().newCDPSession(page);
	await client.send("Input.dispatchTouchEvent", {
		touchPoints: fingers(20),
		type: "touchStart",
	});
	for (const spread of [30, 40]) {
		// oxlint-disable-next-line no-await-in-loop -- 손가락은 차례로 움직여야 한다
		await client.send("Input.dispatchTouchEvent", {
			touchPoints: fingers(spread),
			type: "touchMove",
		});
	}
	await client.send("Input.dispatchTouchEvent", {
		touchPoints: [],
		type: "touchEnd",
	});
	await expect(size).toHaveValue("200");
	await page.getByRole("button", { name: "되돌리기" }).tap();
	await expect(size).toHaveValue("100");
});
