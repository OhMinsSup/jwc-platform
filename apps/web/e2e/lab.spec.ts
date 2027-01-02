import { expect, test } from "@playwright/test";

test("Labs 목록은 로그인 없이 열리고 검색에 노출하지 않는다", async ({
	page,
}) => {
	await page.goto("/lab");
	await expect(
		page.getByRole("heading", { name: "Labs", level: 1 }),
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

test("처음 화면의 Labs 메뉴로 편집기에 들어갔다가 목록으로 돌아온다", async ({
	page,
}) => {
	await page.goto("/");
	const menu = page
		.getByRole("navigation", { name: "주 메뉴" })
		.getByRole("link", { name: "Labs" });
	await menu.click();
	await expect(
		page.getByRole("heading", { name: "Labs", level: 1 }),
	).toBeVisible();
	await expect(menu).toHaveAttribute("aria-current", "page");
	await page.getByRole("link", { name: /이미지 인쇄 편집기/u }).click();
	await expect(
		page.getByRole("heading", { name: "이미지 인쇄 편집기", level: 1 }),
	).toBeVisible();
	await page.getByRole("link", { name: "Labs 목록" }).click();
	await expect(page).toHaveURL(/\/lab$/u);
});
