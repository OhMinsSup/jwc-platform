import { expect, test } from "@playwright/test";

import {
	assertAdminPushFlow,
	assertPreviewAcrossViewports,
	assertPreviewHeaderFlush,
	confirmDeleteDialog,
	createFormFromConsole,
	loginAdmin,
	menuLink,
	mockBrowserPushSupport,
	openConsole,
	openPage,
	submitVipForm,
} from "./admin-console-helpers";
import {
	E2E_ADMIN,
	adminSeedSql,
	endReadyAdminSessionSql,
	readyAdminSessionSql,
} from "./auth-fixture";
import {
	CONSOLE_FORM_SLUGS,
	deleteConsoleFormsSql,
} from "./console-forms-fixture";
import { executeE2ESql } from "./database";
import {
	assertOverwriteDraft,
	assertReloadLatestDraft,
} from "./draft-conflict-helpers";
import { E2E_CHAT_FORM, E2E_FORM, E2E_VIP_FORM } from "./fixture";

test.beforeEach(async () => {
	executeE2ESql(await adminSeedSql(Date.now()));
});

test("미인증 접근 거절 → SMS 인증 → 다음 로그인으로 관리 화면 진입", async ({
	page,
}) => {
	await loginAdmin(page);
	await expect(page).toHaveURL(/\/admin\/verify-phone$/u);
	await expect(
		page.getByRole("heading", { name: "휴대전화 인증" }),
	).toBeVisible();
	await page.getByLabel("가입 이메일", { exact: true }).fill(E2E_ADMIN.email);
	await page
		.getByLabel("휴대전화 번호", { exact: true })
		.fill(E2E_ADMIN.phoneNumber);
	await page.getByLabel("문자 인증번호", { exact: true }).fill(E2E_ADMIN.code);
	await page.getByRole("button", { name: "인증 완료", exact: true }).click();
	await expect(page).toHaveURL(/\/admin\/login$/u);
	await loginAdmin(page);
	await expect(
		page.getByRole("heading", { name: "폼", exact: true }),
	).toBeVisible();
	await page.context().clearCookies();
	await openPage(page, "/admin");
	await expect(page).toHaveURL(/\/admin\/login$/u);
});

test("허용되지 않은 이메일의 가입은 거절하고 관리 화면을 열지 않는다", async ({
	page,
}) => {
	await openPage(page, "/admin/signup");
	await page.getByLabel("이름", { exact: true }).fill("가입 테스트");
	await page.getByLabel("이메일", { exact: true }).fill("unknown@example.org");
	await page.getByLabel("비밀번호", { exact: true }).fill(E2E_ADMIN.password);
	await page.getByLabel("휴대전화 번호", { exact: true }).fill("01087654321");
	await page
		.getByRole("button", { name: "인증 문자 받기", exact: true })
		.click();
	await expect(page.getByRole("alert")).toContainText("인증할 수 없습니다");
	await expect(page).toHaveURL(/\/admin\/signup$/u);
});

test("비밀번호가 맞아도 허용되지 않은 관리자에게 접근 거절을 안내한다", async ({
	page,
}) => {
	const email = "unlisted@example.org";
	executeE2ESql(
		`UPDATE user SET email = '${email}' WHERE id = '${E2E_ADMIN.id}';`,
	);
	const signedIn = page.waitForResponse("**/api/auth/sign-in/email");
	await loginAdmin(page, email);
	const response = await signedIn;
	expect(response.status()).toBe(200);
	await expect(page.getByRole("alert")).toContainText(
		"관리자 접근 권한이 없습니다",
	);
	await expect(page).toHaveURL(/\/admin\/login$/u);
	await expect(
		page.getByRole("button", { name: "로그인", exact: true }),
	).toBeEnabled();
});

test("로그인 성공 응답 뒤 세션이 없으면 쿠키와 접속 주소 확인을 안내한다", async ({
	page,
}) => {
	await page.route("**/api/auth/sign-in/email", (route) =>
		route.fulfill({
			json: {
				redirect: false,
				token: "e2e-only-session-not-persisted",
				user: { id: E2E_ADMIN.id, email: E2E_ADMIN.email },
			},
		}),
	);
	await loginAdmin(page);
	await expect(page.getByRole("alert")).toContainText(
		"로그인 세션을 확인하지 못했습니다",
	);
	await expect(page).toHaveURL(/\/admin\/login$/u);
	await expect(
		page.getByRole("button", { name: "로그인", exact: true }),
	).toBeEnabled();
});

const SERVER_FN_REQUESTS = "/_serverFn/";

/**
 * 인증을 마친 관리자의 콘솔 동작. 허용 목록의 E2E 이메일이 하나라 같은 사용자를 쓰는 위 테스트와
 * 다른 파일로 나누면 병렬 worker끼리 사용자를 지우고 다시 넣어 서로 깨뜨린다. 그래서 이 파일에 둔다.
 */
test.describe("인증을 마친 관리자 콘솔", () => {
	test.beforeEach(() => {
		executeE2ESql(readyAdminSessionSql(Date.now()));
	});

	test.afterEach(() => {
		executeE2ESql(deleteConsoleFormsSql);
	});

	test("콘솔 화면 이동은 접근 확인을 다시 묻지 않고, 들어간 화면의 데이터만 읽는다", async ({
		page,
		baseURL,
	}) => {
		await openConsole(page, baseURL);
		const calls: string[] = [];
		page.on("request", (request) => {
			if (request.url().includes(SERVER_FN_REQUESTS)) {
				calls.push(request.url());
			}
		});
		await menuLink(page, "관리자").click();
		await expect(
			page.getByRole("heading", { name: "관리자", exact: true }),
		).toBeVisible();
		await page.waitForLoadState("networkidle");
		// 초대 목록 + 감사 기록 두 개만. 접근 확인은 콘솔에 들어올 때 한 번 했다
		expect(calls).toHaveLength(2);
		await menuLink(page, "폼").click();
		await expect(
			page.getByRole("heading", { name: "폼", exact: true }),
		).toBeVisible();
		await page.waitForLoadState("networkidle");
		// 돌아온 목록 하나만 다시 읽는다
		expect(calls).toHaveLength(3);
	});

	test("메뉴의 Labs는 편집하던 화면을 두고 새 창으로 연다", async ({
		page,
		baseURL,
	}) => {
		await openConsole(page, baseURL);
		const opened = page.waitForEvent("popup");
		await menuLink(page, "Labs (새 창)").click();
		const labs = await opened;
		await expect(
			labs.getByRole("heading", { name: "Labs", level: 1 }),
		).toBeVisible();
	});

	test("새 폼: 이미 쓰는 주소는 거절을 안내하고, 새 주소로 만들면 편집 화면으로 이동한다", async ({
		page,
		baseURL,
	}) => {
		await openConsole(page, baseURL);
		await page.getByRole("button", { name: "새 폼", exact: true }).click();
		const dialog = page.getByRole("dialog", { name: "새 폼 만들기" });
		await dialog.getByLabel("제목", { exact: true }).fill("E2E 생성 폼");
		const slug = dialog.getByLabel("주소", { exact: true });
		await slug.fill(E2E_FORM.slug);
		const submit = dialog.getByRole("button", { name: "만들고 편집하기" });
		await submit.click();
		await expect(dialog.getByRole("alert")).toBeVisible();
		await expect(submit).toBeEnabled();
		await slug.fill(CONSOLE_FORM_SLUGS.created);
		await submit.click();
		await expect(page).toHaveURL(/\/admin\/forms\/[^/]+$/u);
	});

	test("초안 충돌: 다른 탭이 먼저 저장했으면 덮어쓰지 않고 묻고, 최신 초안을 불러온다", async ({
		page,
		baseURL,
	}) => {
		await assertReloadLatestDraft(page, baseURL);
	});

	test("초안 충돌: 덮어쓰면 내 내용이 남고, 다른 탭은 보지 못한 초안을 발행하지 못한다", async ({
		page,
		baseURL,
	}) => {
		await assertOverwriteDraft(page, baseURL);
	});

	test("초대: 허용 목록에 없는 이메일은 거절을 안내하고 입력값을 남긴다", async ({
		page,
		baseURL,
	}) => {
		await openConsole(page, baseURL);
		await menuLink(page, "관리자").click();
		const email = page.getByLabel("초대할 이메일", { exact: true });
		await email.fill("unlisted@example.org");
		const submit = page.getByRole("button", { name: "초대 코드 만들기" });
		await submit.click();
		await expect(page.getByRole("alert")).toBeVisible();
		await expect(email).toHaveValue("unlisted@example.org");
		await expect(submit).toBeEnabled();
	});

	test("세션이 끝났으면 콘솔 화면 이동이 오류 화면 대신 로그인으로 보낸다", async ({
		page,
		baseURL,
	}) => {
		await openConsole(page, baseURL);
		executeE2ESql(endReadyAdminSessionSql);
		await menuLink(page, "관리자").click();
		await expect(page).toHaveURL(/\/admin\/login$/u);
		await expect(
			page.getByRole("button", { name: "로그인", exact: true }),
		).toBeVisible();
		await expect(page.getByText("문제가 발생했습니다")).toHaveCount(0);
	});

	test("응답 목록: 면제 응답은 납입 버튼 없이 '면제', 일반 응답은 납입으로 바꾸고, 맞는 응답이 없으면 안내한다", async ({
		page,
		baseURL,
	}) => {
		const run = `5${String(Date.now()).slice(-7)}`;
		const vip = {
			name: `면제${run}`,
			phone: `010-${run.slice(0, 4)}-${run.slice(4)}`,
		};
		const payer = {
			name: `회비${run}`,
			phone: `011-${run.slice(0, 4)}-${run.slice(4)}`,
		};
		await mockBrowserPushSupport(page);
		await submitVipForm(page, { ...vip, isVip: true });
		// 완료 화면에는 머리 줄(메뉴)이 없으므로 신청 내역 화면 헤더의 알림 아이콘에서 알림을 켠다
		await page.getByRole("link", { name: "신청 내역 보기" }).click();
		await page.getByRole("button", { name: "이 기기 알림 설정" }).click();
		await page.getByRole("button", { name: "알림 켜기" }).click();
		await expect(
			page.getByText("이 기기에서 알림을 받고 있습니다"),
		).toBeVisible();
		await page.keyboard.press("Escape");
		await submitVipForm(page, { ...payer, isVip: false });

		await openConsole(page, baseURL);
		await openPage(page, `/admin/forms/${E2E_VIP_FORM.id}/submissions`);
		await assertAdminPushFlow(page);
		const search = page.getByRole("searchbox", {
			name: "이름, 연락처 등으로 검색",
		});
		await search.fill(run);
		const vipRow = page.getByRole("row", { name: new RegExp(vip.name, "u") });
		await expect(vipRow).toContainText("면제");
		await expect(
			vipRow.getByRole("button", { name: /납입 여부$/u }),
		).toHaveCount(0);

		const payerRow = page.getByRole("row", {
			name: new RegExp(payer.name, "u"),
		});
		const toggle = payerRow.getByRole("button", {
			name: `${payer.name} 납입 여부`,
		});
		await expect(toggle).toHaveAttribute("aria-pressed", "false");
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-pressed", "true");

		await page.getByRole("button", { name: /^면제/u }).click();
		await expect(vipRow).toBeVisible();
		await expect(payerRow).toHaveCount(0);

		await search.fill(`없는응답${run}`);
		await expect(page.getByText("조건에 맞는 응답이 없습니다")).toBeVisible();
	});

	test("관리자 미리보기: 모바일·태블릿·데스크톱 툴바 깨짐 없이 전환되고 전체 화면으로 확인할 수 있다", async ({
		page,
		baseURL,
	}) => {
		await openConsole(page, baseURL);
		await openPage(page, `/admin/forms/${E2E_CHAT_FORM.id}/preview`);
		await assertPreviewHeaderFlush(page);
		await assertPreviewAcrossViewports(page);
	});

	test("폼 삭제: 설정과 목록에서 주소 재입력 확인 후 삭제하고 목록 갱신·감사 기록을 남긴다", async ({
		page,
		baseURL,
	}) => {
		await openConsole(page, baseURL);
		await createFormFromConsole(page, {
			slug: CONSOLE_FORM_SLUGS.deletedFromSettings,
			title: "설정 삭제 테스트",
		});

		await page.getByRole("link", { name: "설정" }).click();
		await page.getByRole("button", { name: "폼 삭제" }).click();
		await confirmDeleteDialog(page, CONSOLE_FORM_SLUGS.deletedFromSettings);
		await expect(page).toHaveURL(/\/admin\/?$/u);
		await expect(page.getByText("설정 삭제 테스트")).toHaveCount(0);

		await menuLink(page, "관리자").click();
		await expect(
			page.getByRole("cell", { name: "폼 삭제" }).first(),
		).toBeVisible();

		await menuLink(page, "폼").click();
		await createFormFromConsole(page, {
			slug: CONSOLE_FORM_SLUGS.deletedFromList,
			title: "목록 삭제 테스트",
		});
		await menuLink(page, "폼").click();
		await expect(page.getByText("목록 삭제 테스트")).toBeVisible();
		await page.getByRole("button", { name: "목록 삭제 테스트 삭제" }).click();
		await confirmDeleteDialog(page, CONSOLE_FORM_SLUGS.deletedFromList);
		await expect(page.getByText("목록 삭제 테스트")).toHaveCount(0);
	});
});
