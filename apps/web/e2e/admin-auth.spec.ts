import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
	E2E_ADMIN,
	adminSeedSql,
	endReadyAdminSessionSql,
	readyAdminSessionSql,
	signInReadyAdmin,
} from "./auth-fixture";
import { executeE2ESql } from "./database";
import { E2E_CHAT_FORM, E2E_FORM, E2E_VIP_FORM } from "./fixture";

/** "새 폼" 성공 경로가 만드는 폼. 다른 데이터와 섞이지 않게 E2E 전용 주소를 쓰고 끝나면 지운다 */
const CREATED_FORM_SLUG = "e2e-created-form";
const deleteCreatedFormSql = [
	`DELETE FROM form_versions WHERE form_id IN (SELECT id FROM forms WHERE slug = '${CREATED_FORM_SLUG}');`,
	`DELETE FROM forms WHERE slug = '${CREATED_FORM_SLUG}';`,
].join("\n");

async function open(page: Page, path: string) {
	await page.goto(path);
	await page.waitForLoadState("networkidle");
}

async function login(page: Page, email = E2E_ADMIN.email) {
	await open(page, "/admin/login");
	await page.getByLabel("이메일", { exact: true }).fill(email);
	await page.getByLabel("비밀번호", { exact: true }).fill(E2E_ADMIN.password);
	await page.getByRole("button", { name: "로그인", exact: true }).click();
}

test.beforeEach(async () => {
	executeE2ESql(await adminSeedSql(Date.now()));
});

test("미인증 접근 거절 → SMS 인증 → 다음 로그인으로 관리 화면 진입", async ({
	page,
}) => {
	await login(page);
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
	await login(page);
	await expect(
		page.getByRole("heading", { name: "폼", exact: true }),
	).toBeVisible();
	await page.context().clearCookies();
	await open(page, "/admin");
	await expect(page).toHaveURL(/\/admin\/login$/u);
});

test("허용되지 않은 이메일의 가입은 거절하고 관리 화면을 열지 않는다", async ({
	page,
}) => {
	await open(page, "/admin/signup");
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
	await login(page, email);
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
	await login(page);
	await expect(page.getByRole("alert")).toContainText(
		"로그인 세션을 확인하지 못했습니다",
	);
	await expect(page).toHaveURL(/\/admin\/login$/u);
	await expect(
		page.getByRole("button", { name: "로그인", exact: true }),
	).toBeEnabled();
});

const SERVER_FN_REQUESTS = "/_serverFn/";

function menuLink(page: Page, name: string) {
	return page
		.getByRole("navigation", { name: "관리자 메뉴" })
		.getByRole("link", { name, exact: true });
}

async function openConsole(page: Page, baseURL: string | undefined) {
	await signInReadyAdmin(page.context(), baseURL ?? "");
	await page.goto("/admin");
	await page.waitForLoadState("networkidle");
	await expect(
		page.getByRole("heading", { name: "폼", exact: true }),
	).toBeVisible();
}

/** 공개 VIP 폼으로 신청을 하나 제출한다 (목록 화면 확인용) */
async function submitVipForm(
	page: Page,
	applicant: { isVip: boolean; name: string; phone: string },
) {
	await open(page, `/f/${E2E_VIP_FORM.slug}`);
	await page
		.getByRole("button", {
			name: applicant.isVip ? "네, 초대받았어요" : "아니요",
		})
		.click();
	if (applicant.isVip) {
		await page.getByLabel("초대해 준 친구").fill("박친구");
	}
	await page.getByLabel("이름").fill(applicant.name);
	await page.getByLabel("전화번호").fill(applicant.phone);
	await page.getByRole("radio", { name: "전참", exact: true }).click();
	await page.getByRole("button", { name: "다음" }).click();
	await page.getByRole("button", { name: "제출하기" }).click();
	await expect(page.getByText("신청이 완료되었습니다")).toBeVisible();
}

/**
 * 인증을 마친 관리자의 콘솔 동작. 허용 목록의 E2E 이메일이 하나라 같은 사용자를 쓰는 위 테스트와
 * 다른 파일로 나누면 병렬 worker끼리 사용자를 지우고 다시 넣어 서로 깨뜨린다. 그래서 이 파일에 둔다.
 */
test.describe("인증을 마친 관리자 콘솔", () => {
	test.beforeEach(() => {
		executeE2ESql(readyAdminSessionSql(Date.now()));
	});

	test.afterEach(() => {
		executeE2ESql(deleteCreatedFormSql);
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
		await slug.fill(CREATED_FORM_SLUG);
		await submit.click();
		await expect(page).toHaveURL(/\/admin\/forms\/[^/]+$/u);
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
		await submitVipForm(page, { ...vip, isVip: true });
		await submitVipForm(page, { ...payer, isVip: false });

		await openConsole(page, baseURL);
		await open(page, `/admin/forms/${E2E_VIP_FORM.id}/submissions`);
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
		// 진입 질문이 있어도 첫 열이 이름이라 납입 버튼 이름이 신청자 이름으로 붙는다
		const toggle = payerRow.getByRole("button", {
			name: `${payer.name} 납입 여부`,
		});
		await expect(toggle).toHaveAttribute("aria-pressed", "false");
		await toggle.click();
		await expect(toggle).toHaveAttribute("aria-pressed", "true");

		// 면제 필터로 VIP 응답만 걸러 볼 수 있다
		await page.getByRole("button", { name: /^면제/u }).click();
		await expect(vipRow).toBeVisible();
		await expect(payerRow).toHaveCount(0);

		await search.fill(`없는응답${run}`);
		await expect(page.getByText("조건에 맞는 응답이 없습니다")).toBeVisible();
	});

	test("관리자 미리보기와 콘솔은 모바일·태블릿·데스크톱 전환에서 가로 오버플로 없이 표시된다", async ({
		page,
		baseURL,
	}) => {
		const checkDevice = async (label: string) => {
			await page.getByRole("radio", { name: label }).click();
			await expect(page.locator(".ob-chat-shell")).toBeVisible();
			// 헤더가 미리보기 카드 안쪽 좌우 끝까지 빈틈없이 밀착되는지 확인
			const headerGap = await page.evaluate(() => {
				const header = document.querySelector(".ob-header");
				const frame = header?.closest(".overflow-y-auto");
				if (!header || !frame) {
					return 999;
				}
				const h = header.getBoundingClientRect();
				const f = frame.getBoundingClientRect();
				return Math.max(
					Math.abs(h.left - (f.left + 1)),
					Math.abs(h.right - (f.right - 1)),
				);
			});
			expect(headerGap).toBeLessThanOrEqual(4);
		};
		const checkViewport = async (width: number, height: number) => {
			await page.setViewportSize({ width, height });
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth > window.innerWidth,
			);
			expect(overflow).toBe(false);
		};
		await openConsole(page, baseURL);
		await open(page, `/admin/forms/${E2E_CHAT_FORM.id}/preview`);
		await checkDevice("모바일");
		await checkDevice("태블릿");
		await checkDevice("데스크톱");
		await checkViewport(390, 844);
		await checkViewport(768, 1024);
		await checkViewport(1280, 800);
	});
});
