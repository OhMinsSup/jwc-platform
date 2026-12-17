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
	const nav = page.getByRole("navigation", { name: "신청 단계" });
	await expect(nav).toBeVisible();
	await expectPushedBesideDrawer(body);
	// 밀린 화면이 가로 스크롤을 만들지 않는다
	const scrollWidth = await page.evaluate(
		() => document.documentElement.scrollWidth,
	);
	expect(scrollWidth).toBeLessThanOrEqual(390);

	await page.keyboard.press("Escape");
	await expect(nav).toBeHidden();
	await expectPushReset(body);
});

test("대화 메뉴에서 에이전트 정보로 넘어가도 화면이 제자리로 돌아오고 허브만 열린다", async ({
	page,
}) => {
	await page.goto(`/f/${E2E_CHAT_FORM.slug}`);
	await page.waitForLoadState("networkidle");
	const body = page.locator("body");
	await page.getByRole("button", { name: "대화 메뉴 열기" }).click();
	await expectPushedBesideDrawer(body);

	await page.getByRole("button", { name: "에이전트 정보 열기" }).click();
	await expect(page.locator(".ob-hub-dialog")).toBeVisible();
	await expect(page.getByRole("navigation", { name: "신청 단계" })).toHaveCount(
		0,
	);
	await expectPushReset(body);

	// 허브를 닫은 뒤에도 메뉴를 다시 열고 닫을 수 있다
	await page
		.locator(".ob-hub-dialog")
		.getByRole("button", { name: "닫기" })
		.click();
	await page.getByRole("button", { name: "대화 메뉴 열기" }).click();
	await expectPushedBesideDrawer(body);
	await page.keyboard.press("Escape");
	await expectPushReset(body);
});
