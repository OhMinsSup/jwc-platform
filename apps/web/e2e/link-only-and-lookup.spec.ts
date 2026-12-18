import { randomInt } from "node:crypto";

import { expect, test } from "@playwright/test";

import { E2E_LINK_ONLY_DEFINITION, E2E_LINK_ONLY_FORM } from "./fixture";

const LINK_ONLY_PATH = `/f/${E2E_LINK_ONLY_FORM.slug}`;
const LINK_ONLY_TITLE = E2E_LINK_ONLY_DEFINITION.title;

/** 번호당 문자 요청 제한(1시간 3회)에 걸리지 않게 실행마다 다른 번호를 쓴다 */
function randomMobile(): string {
	return `010-${randomInt(1000, 10_000)}-${randomInt(1000, 10_000)}`;
}

test("링크 전용 폼은 첫 화면 목록·사이트맵에 없고, 링크로 열면 검색 제외로 보인다", async ({
	page,
}) => {
	await page.goto("/");
	await expect(
		page.getByRole("heading", { name: "접수 중인 신청서" }),
	).toBeVisible();
	await expect(page.getByRole("link", { name: LINK_ONLY_TITLE })).toHaveCount(
		0,
	);

	const sitemap = await page.request.get("/sitemap.xml");
	expect(await sitemap.text()).not.toContain(LINK_ONLY_PATH);

	const response = await page.request.get(LINK_ONLY_PATH);
	expect(response.status()).toBe(200);
	const html = await response.text();
	expect(html).toContain(LINK_ONLY_TITLE);
	expect(html).toContain('name="robots" content="noindex, nofollow"');
	expect(html).not.toContain('rel="canonical"');
});

test("내 신청 내역: 첫 화면에서 들어가 이 기기 내역이 비어 있음을 보인다", async ({
	page,
}) => {
	await page.goto("/");
	await page.waitForLoadState("networkidle");
	await page
		.getByRole("link", { name: "이미 신청했다면 내 신청 내역 보기" })
		.click();
	await expect(page).toHaveURL(/\/me$/u);
	await expect(
		page.getByRole("heading", { level: 1, name: "내 신청 내역" }),
	).toBeVisible();
	await expect(
		page.getByText("이 기기에서 신청한 내역이 없습니다"),
	).toBeVisible();
});

test("내 신청 내역 불러오기 팝업: 빈 칸·틀린 번호는 오류를 보이고 요청하지 않는다", async ({
	page,
}) => {
	await page.goto("/me");
	await page.waitForLoadState("networkidle");
	await page.getByRole("button", { name: "신청 내역 불러오기" }).click();
	await page.getByRole("button", { name: "인증번호 받기" }).click();
	await expect(page.getByText("이름을 입력해주세요")).toBeVisible();
	await page.getByLabel("휴대폰 번호").fill("010-12");
	await expect(
		page.getByText(/올바른 휴대전화 번호를 입력해주세요/u),
	).toBeVisible();
	await expect(page.getByText(/인증번호를 보냈어요/u)).toHaveCount(0);
});

test("내 신청 내역 불러오기 팝업: 이름과 번호를 넣으면 인증번호 입력 단계로 넘어간다", async ({
	page,
}) => {
	const phone = randomMobile();
	await page.goto("/me");
	await page.waitForLoadState("networkidle");
	await page.getByRole("button", { name: "신청 내역 불러오기" }).click();
	await page.getByLabel("이름").fill("홍길동");
	await page.getByLabel("휴대폰 번호").fill(phone);
	await page.getByRole("button", { name: "인증번호 받기" }).click();
	await expect(page.getByText(`${phone}로 인증번호를 보냈어요`)).toBeVisible();
	await expect(page.getByLabel("인증번호 6자리")).toBeVisible();
});
