import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { E2E_VIP_FORM } from "./fixture";

const FORM_PATH = `/f/${E2E_VIP_FORM.slug}`;
const ENTRY_TITLE = "친구의 소개로 초대받은 VIP이신가요?";

/** 신청 화면을 열고 하이드레이션이 끝날 때까지 기다린다 (그 전 클릭은 React가 받지 못한다) */
async function openForm(page: Page) {
	await page.goto(FORM_PATH);
	await page.waitForLoadState("networkidle");
}

function entryDialog(page: Page) {
	return page.getByRole("alertdialog", { name: ENTRY_TITLE });
}

async function fillBasics(page: Page) {
	await page.getByLabel("이름").fill("김테스트");
	await page.getByLabel("전화번호").fill("010-2222-3333");
	await page.getByRole("radio", { name: "전참", exact: true }).click();
}

test("들어오면 VIP 여부를 먼저 묻고, VIP는 초대한 친구를 적고 회비 없이 신청한다", async ({
	page,
}) => {
	await openForm(page);
	await expect(entryDialog(page)).toBeVisible();
	await page.getByRole("button", { name: "네, 초대받았어요" }).click();
	await expect(entryDialog(page)).toBeHidden();

	await page.getByLabel("초대해 준 친구").fill("박친구");
	await fillBasics(page);
	await page.getByRole("button", { name: "다음" }).click();

	await expect(
		page.getByRole("heading", { name: "신청 내용 확인" }),
	).toBeVisible();
	await expect(page.getByText("면제 (VIP)")).toBeVisible();
	await page.getByRole("button", { name: "제출하기" }).click();
	await expect(page.getByText("신청이 완료되었습니다")).toBeVisible();
});

test("VIP가 초대한 친구를 비우면 넘어가지 않는다", async ({ page }) => {
	await openForm(page);
	await page.getByRole("button", { name: "네, 초대받았어요" }).click();
	await fillBasics(page);
	await page.getByRole("button", { name: "다음" }).click();

	await expect(page.getByLabel("초대해 준 친구")).toHaveAttribute(
		"aria-invalid",
		"true",
	);
	await expect(
		page.getByRole("heading", { name: "신청 내용 확인" }),
	).toHaveCount(0);
});

test("VIP가 아니면 초대 질문 없이 옵션별 회비를 안내하고, 다시 선택하면 팝업이 다시 뜬다", async ({
	page,
}) => {
	await openForm(page);
	await page.getByRole("button", { name: "아니요" }).click();
	await expect(page.getByLabel("초대해 준 친구")).toHaveCount(0);

	await fillBasics(page);
	await page.getByRole("button", { name: "다음" }).click();
	await expect(page.getByText("65,000원")).toBeVisible();

	await page.getByRole("button", { name: "이전" }).click();
	await page.getByRole("button", { name: "다시 선택" }).click();
	await expect(entryDialog(page)).toBeVisible();
});
