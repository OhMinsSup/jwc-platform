import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { createFormFromConsole, openConsole } from "./admin-console-helpers";
import { CONSOLE_FORM_SLUGS } from "./console-forms-fixture";

function titleField(page: Page) {
	return page.getByLabel("폼 제목", { exact: true });
}

function conflictDialog(page: Page) {
	return page.getByRole("alertdialog", {
		name: "다른 곳에서 이 초안을 먼저 저장했습니다",
	});
}

async function openSettings(page: Page) {
	await page.waitForLoadState("networkidle");
	await page.getByRole("tab", { name: /^설정/u }).click();
	await expect(titleField(page)).toBeVisible();
}

async function saveTitle(page: Page, title: string) {
	await titleField(page).fill(title);
	await page.getByRole("button", { name: "초안 저장" }).click();
}

/** 새 폼을 두 탭에서 열고 둘째 탭이 먼저 저장한다. 첫 탭은 그 사실을 모른다 */
async function openDraftTwice(page: Page, baseURL: string | undefined) {
	await openConsole(page, baseURL);
	await createFormFromConsole(page, {
		slug: CONSOLE_FORM_SLUGS.draftConflict,
		title: "처음 제목",
	});
	await openSettings(page);
	const other = await page.context().newPage();
	await other.goto(page.url());
	await openSettings(other);
	await saveTitle(other, "먼저 저장한 제목");
	await expect(other.getByText("초안을 저장했습니다.")).toBeVisible();
	return other;
}

/** 계속 편집하면 내 내용이 남고, 최신 초안을 불러오면 그 위에서 다시 저장할 수 있다 */
export async function assertReloadLatestDraft(
	page: Page,
	baseURL: string | undefined,
) {
	await openDraftTwice(page, baseURL);
	await saveTitle(page, "나중에 쓴 제목");
	await expect(conflictDialog(page)).toBeVisible();
	await page.getByRole("button", { name: "계속 편집" }).click();
	await expect(conflictDialog(page)).toBeHidden();
	await expect(titleField(page)).toHaveValue("나중에 쓴 제목");

	await page.getByRole("button", { name: "초안 저장" }).click();
	await page.getByRole("button", { name: "최신 초안 불러오기" }).click();
	await expect(conflictDialog(page)).toBeHidden();
	await openSettings(page);
	await expect(titleField(page)).toHaveValue("먼저 저장한 제목");
	await saveTitle(page, "불러온 뒤 고친 제목");
	await expect(page.getByText("초안을 저장했습니다.")).toBeVisible();
}

/** 덮어쓰면 내 내용이 남고, 그것을 보지 못한 다른 탭은 발행하지 못한다 */
export async function assertOverwriteDraft(
	page: Page,
	baseURL: string | undefined,
) {
	const other = await openDraftTwice(page, baseURL);
	await saveTitle(page, "내 제목");
	await page.getByRole("button", { name: "내 내용으로 덮어쓰기" }).click();
	await expect(conflictDialog(page)).toBeHidden();
	await expect(page.getByText("초안을 저장했습니다.")).toBeVisible();

	await other.getByRole("button", { name: "발행", exact: true }).click();
	await expect(conflictDialog(other)).toBeVisible();

	await page.reload();
	await openSettings(page);
	await expect(titleField(page)).toHaveValue("내 제목");
	await page.getByRole("button", { name: "발행", exact: true }).click();
	await expect(page.getByText(/버전 1을\(를\) 발행했습니다/u)).toBeVisible();
}
