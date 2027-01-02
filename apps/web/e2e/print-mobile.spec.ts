import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { openEditor, openPanel, setValue, slot, upload } from "./print-helpers";

test.use({
	hasTouch: true,
	isMobile: true,
	viewport: { height: 664, width: 390 },
});

function sheet(page: Page) {
	return page.getByRole("dialog", { name: "편집 메뉴" });
}

function firstSlot(page: Page) {
	return slot(page, "1장 1번 칸");
}

test.beforeEach(async ({ page }) => {
	await openEditor(page);
	await upload(page, "square.png");
	await expect(firstSlot(page)).toBeAttached();
});

test("아래 메뉴로 시트를 열고, 탭을 바꾸고, 닫는다", async ({ page }) => {
	await expect(sheet(page)).toBeHidden();
	await openPanel(page, "이미지");
	await expect(
		page.getByRole("heading", { exact: true, name: "이미지" }),
	).toBeVisible();
	await openPanel(page, "여백");
	await expect(page.getByRole("heading", { name: "여백" })).toBeVisible();
	await expect(
		page.getByRole("heading", { exact: true, name: "이미지" }),
	).toBeHidden();
	const gap = page.getByLabel("가운데 여백", { exact: true });
	await expect(gap).toBeInViewport({ ratio: 1 });
	await page.getByRole("button", { name: "가운데 여백 늘리기" }).tap();
	await page.getByRole("button", { name: "가운데 여백 늘리기" }).tap();
	await expect(gap).toHaveValue("2");
	await sheet(page).getByRole("button", { name: "닫기" }).tap();
	await expect(sheet(page)).toBeHidden();
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth - innerWidth,
	);
	expect(overflow).toBe(0);
});

test("시트를 연 채로 뒤의 칸을 누르면 편집으로 바뀌고 칸을 가리지 않는다", async ({
	page,
}) => {
	await openPanel(page, "여백");
	await setValue(page, "가운데 여백", "4.25");
	await firstSlot(page).tap();
	await expect(
		page.getByRole("heading", { name: "고른 이미지" }),
	).toBeVisible();
	await expect
		.poll(async () => {
			const [slotBox, sheetBox] = await Promise.all([
				firstSlot(page).boundingBox(),
				sheet(page).boundingBox(),
			]);
			return (
				(sheetBox?.y ?? 0) - (slotBox?.y ?? 0) - (slotBox?.height ?? Infinity)
			);
		})
		.toBeGreaterThanOrEqual(0);
	await openPanel(page, "여백");
	await expect(page.getByLabel("가운데 여백", { exact: true })).toHaveValue(
		"4.25",
	);
});

test("시트를 아래로 끌어 내리면 닫힌다", async ({ page }) => {
	await openPanel(page, "용지");
	await expect(sheet(page).getByRole("tablist")).toBeInViewport({ ratio: 1 });
	const box = await sheet(page).boundingBox();
	const client = await page.context().newCDPSession(page);
	const finger = (moved: number) => [{ x: 195, y: (box?.y ?? 0) + 20 + moved }];
	await client.send("Input.dispatchTouchEvent", {
		touchPoints: finger(0),
		type: "touchStart",
	});
	for (const moved of [60, 120, 180, 240]) {
		// oxlint-disable-next-line no-await-in-loop -- 손가락은 차례로 움직여야 한다
		await client.send("Input.dispatchTouchEvent", {
			touchPoints: finger(moved),
			type: "touchMove",
		});
	}
	await client.send("Input.dispatchTouchEvent", {
		touchPoints: [],
		type: "touchEnd",
	});
	await expect(sheet(page)).toBeHidden();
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
