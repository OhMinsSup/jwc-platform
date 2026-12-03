import { expect, test } from "@playwright/test";

test("디자인 시스템 카탈로그는 검색 비노출(noindex)과 robots 차단을 유지한다", async ({
	page,
}) => {
	const response = await page.request.get("/design-system");
	expect(response.status()).toBe(200);
	const html = await response.text();
	expect(html).toContain("<title>디자인 시스템 | Formpass</title>");
	expect(html).toContain('name="robots" content="noindex, nofollow"');
	expect(html).not.toContain('rel="canonical"');

	const robots = await page.request.get("/robots.txt");
	expect(await robots.text()).toContain("Disallow: /design-system\n");
});

test("디자인 시스템 쇼케이스의 토큰·오버레이·패턴 컴포넌트가 인터랙티브하게 동작한다", async ({
	page,
}) => {
	await page.goto("/design-system");
	await page.waitForLoadState("networkidle");

	await expect(
		page.getByRole("heading", { name: "Formpass 디자인 시스템", level: 1 }),
	).toBeVisible();
	await expect(
		page.getByRole("heading", { name: "시맨틱 컬러 토큰" }),
	).toBeVisible();

	await page.getByRole("tab", { name: "오버레이" }).click();
	await page.getByRole("button", { name: "Dialog 열기" }).click();
	await expect(
		page.getByRole("heading", { name: "Montage 상승 모달" }),
	).toBeVisible();
	await page.getByRole("button", { name: "닫기" }).first().click();

	await page.getByRole("button", { name: "ConfirmDialog (위험)" }).click();
	await expect(
		page.getByRole("heading", { name: "항목을 삭제할까요?" }),
	).toBeVisible();
	await page.getByRole("button", { name: "삭제", exact: true }).click();
	await expect(
		page.getByText("삭제 확인 동작이 실행되었습니다."),
	).toBeVisible();

	await page.getByRole("tab", { name: "패턴" }).click();
	const openFilter = page.getByRole("button", { name: /접수 중/u });
	await openFilter.click();
	await expect(openFilter).toHaveAttribute("aria-pressed", "true");
});
