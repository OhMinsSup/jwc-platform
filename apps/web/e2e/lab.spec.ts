import { expect, test } from "@playwright/test";

test("위젯 목록은 로그인 없이 열리고 검색에 노출하지 않는다", async ({
	page,
}) => {
	await page.goto("/lab");
	await expect(
		page.getByRole("heading", { name: "위젯", level: 1 }),
	).toBeVisible();
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
		"content",
		"noindex, nofollow",
	);

	const robots = await page.request.get("/robots.txt");
	expect(await robots.text()).toContain("Disallow: /lab\n");
});

test("없는 위젯 주소는 404 화면을 보여 준다", async ({ page }) => {
	const response = await page.goto("/lab/missing-widget");
	expect(response?.status()).toBe(404);
	await expect(page.getByText("페이지를 찾을 수 없습니다")).toBeVisible();
});
