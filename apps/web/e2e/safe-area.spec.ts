import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { E2E_CHAT_FORM } from "./fixture";

/**
 * 노치 기기를 가로로 들었을 때(viewport-fit=cover) 내용이 좌우 노치 아래로 들어가지 않는지 확인한다.
 * Chromium DevTools의 safe area 흉내(Emulation.setSafeAreaInsetsOverride)로 좌우 47px 노치를 만든다.
 */
const NOTCH = 47;

async function emulateLandscapeNotch(page: Page) {
	const cdp = await page.context().newCDPSession(page);
	await cdp.send("Emulation.setSafeAreaInsetsOverride", {
		insets: {
			bottom: 21,
			bottomMax: 21,
			left: NOTCH,
			leftMax: NOTCH,
			right: NOTCH,
			rightMax: NOTCH,
			top: 0,
			topMax: 0,
		},
	});
}

async function expectInsideNotch(page: Page, selector: string) {
	const box = await page.locator(selector).first().boundingBox();
	const width = page.viewportSize()?.width ?? 0;
	expect(box, selector).not.toBeNull();
	if (box) {
		expect(box.x, `${selector} 왼쪽`).toBeGreaterThanOrEqual(NOTCH);
		expect(
			width - (box.x + box.width),
			`${selector} 오른쪽`,
		).toBeGreaterThanOrEqual(NOTCH);
	}
}

test.use({
	hasTouch: true,
	isMobile: true,
	viewport: { width: 844, height: 390 },
});

test("가로 노치 기기에서 공개 대화 화면의 머리·대화·입력창이 좌우 노치를 피한다", async ({
	page,
}) => {
	await emulateLandscapeNotch(page);
	await page.goto(`/f/${E2E_CHAT_FORM.slug}`);
	await page.waitForLoadState("networkidle");
	await page.getByRole("radio", { name: /전 일정 참석/u }).click();
	await expect(page.locator("#chat-field-name")).toBeVisible();

	await expectInsideNotch(page, "header a");
	await expectInsideNotch(page, ".ob-header");
	await expectInsideNotch(page, ".ob-composer");
	await expectInsideNotch(page, "footer");
});
