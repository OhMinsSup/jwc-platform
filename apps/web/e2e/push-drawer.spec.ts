import { expect, test } from "@playwright/test";

import { E2E_CHAT_FORM } from "./fixture";
import {
	expectPushReset,
	expectPushedBesideDrawer,
} from "./push-drawer-helpers";

/**
 * 대화 메뉴(왼쪽 서랍)가 열리면 화면 전체가 서랍 폭만큼 오른쪽으로 밀리고(push),
 * 닫히면 변형 없이 제자리로 돌아오는지 확인한다.
 */
test.use({
	hasTouch: true,
	isMobile: true,
	viewport: { height: 844, width: 390 },
});

test("대화 메뉴를 열면 화면이 서랍 옆으로 밀리고, 닫으면 제자리로 돌아온다", async ({
	page,
}) => {
	await page.goto(`/f/${E2E_CHAT_FORM.slug}`);
	await page.waitForLoadState("networkidle");
	const body = page.locator("body");
	await expectPushReset(body);

	await page.getByRole("button", { name: "대화 메뉴 열기" }).click();
	const directions = page.getByRole("region", { name: "광림수도원 길찾기" });
	await expect(directions).toBeVisible();
	await expectPushedBesideDrawer(body);
	// 밀린 화면이 가로 스크롤을 만들지 않는다
	const scrollWidth = await page.evaluate(
		() => document.documentElement.scrollWidth,
	);
	expect(scrollWidth).toBeLessThanOrEqual(390);

	await page.keyboard.press("Escape");
	await expect(directions).toBeHidden();
	await expectPushReset(body);
});

test("대화 메뉴를 여러 번 열고 닫아도 화면 밀림과 복원이 정상 동작한다", async ({
	page,
}) => {
	await page.goto(`/f/${E2E_CHAT_FORM.slug}`);
	await page.waitForLoadState("networkidle");
	const body = page.locator("body");

	await page.getByRole("button", { name: "대화 메뉴 열기" }).click();
	await expectPushedBesideDrawer(body);
	await page.keyboard.press("Escape");
	await expectPushReset(body);

	await page.getByRole("button", { name: "대화 메뉴 열기" }).click();
	await expectPushedBesideDrawer(body);
	await page.keyboard.press("Escape");
	await expectPushReset(body);
});
