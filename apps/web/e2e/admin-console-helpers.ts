import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

import { E2E_ADMIN, signInReadyAdmin } from "./auth-fixture";
import { E2E_CHAT_DEFINITION, E2E_VIP_FORM } from "./fixture";
import {
	expectPushReset,
	expectPushedBesideDrawer,
} from "./push-drawer-helpers";

export async function openPage(page: Page, path: string) {
	await page.goto(path);
	await page.waitForLoadState("networkidle");
}

export async function loginAdmin(page: Page, email = E2E_ADMIN.email) {
	await openPage(page, "/admin/login");
	await page.getByLabel("이메일", { exact: true }).fill(email);
	await page.getByLabel("비밀번호", { exact: true }).fill(E2E_ADMIN.password);
	await page.getByRole("button", { name: "로그인", exact: true }).click();
}

export function menuLink(page: Page, name: string) {
	return page
		.getByRole("navigation", { name: "관리자 메뉴" })
		.getByRole("link", { name, exact: true });
}

export async function openConsole(page: Page, baseURL: string | undefined) {
	await signInReadyAdmin(page.context(), baseURL ?? "");
	await page.goto("/admin");
	await page.waitForLoadState("networkidle");
	await expect(
		page.getByRole("heading", { name: "폼", exact: true }),
	).toBeVisible();
}

export async function createFormFromConsole(
	page: Page,
	input: { slug: string; title: string },
) {
	await page.getByRole("button", { name: "새 폼", exact: true }).click();
	const dialog = page.getByRole("dialog", { name: "새 폼 만들기" });
	await dialog.getByLabel("제목", { exact: true }).fill(input.title);
	await dialog.getByLabel("주소", { exact: true }).fill(input.slug);
	await dialog.getByRole("button", { name: "만들고 편집하기" }).click();
	await expect(page).toHaveURL(/\/admin\/forms\/[^/]+$/u);
}

/** 공개 VIP 폼으로 신청을 하나 제출한다 (목록 화면 확인용) */
export async function submitVipForm(
	page: Page,
	applicant: { isVip: boolean; name: string; phone: string },
) {
	await openPage(page, `/f/${E2E_VIP_FORM.slug}`);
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

async function assertNoHorizontalOverflow(page: Page, label: string) {
	const overflow = await page.evaluate(
		() => document.documentElement.scrollWidth > window.innerWidth,
	);
	expect(overflow, `${label}: 가로 오버플로가 없어야 합니다`).toBe(false);
}

async function assertDeviceSegment(
	page: Page,
	viewport: { name: string; width: number },
	label: string,
) {
	const radio = page.getByRole("radio", { name: label });
	await radio.click();
	const box = await radio.boundingBox();
	expect(box).not.toBeNull();
	if (box) {
		expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
		// 세그먼트 텍스트가 2줄로 깨지지 않는지 확인 (h-8 = 32px)
		expect(box.height).toBeLessThanOrEqual(36);
	}
	await assertNoHorizontalOverflow(page, `${viewport.name} device-${label}`);
}

export async function assertPreviewHeaderFlush(page: Page) {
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
}

async function assertPreviewResponsiveAndFullscreen(
	page: Page,
	viewport: { height: number; name: string; width: number },
) {
	await page.setViewportSize({
		height: viewport.height,
		width: viewport.width,
	});
	await assertNoHorizontalOverflow(page, `${viewport.name} preview-initial`);
	await assertDeviceSegment(page, viewport, "모바일");
	await assertDeviceSegment(page, viewport, "태블릿");
	await assertDeviceSegment(page, viewport, "데스크톱");

	await page.getByRole("button", { name: "전체 화면" }).click();
	const dialog = page.getByRole("dialog", { name: E2E_CHAT_DEFINITION.title });
	await expect(dialog).toBeVisible();
	const dialogBox = await dialog.boundingBox();
	expect(dialogBox).not.toBeNull();
	if (dialogBox) {
		expect(dialogBox.width).toBeGreaterThanOrEqual(viewport.width - 2);
		expect(dialogBox.height).toBeGreaterThanOrEqual(viewport.height - 2);
	}
	await expect(dialog.locator(".ob-chat-shell")).toBeVisible();
	await assertNoHorizontalOverflow(page, `${viewport.name} fullscreen`);

	// 전체 화면 안의 중첩 드로어(대화 메뉴)가 가려지거나 막히지 않고 정상 동작하는지 확인
	// 메뉴가 열리면 미리보기 화면 전체가 서랍 옆으로 밀리고, 닫히면 제자리로 돌아온다
	await dialog.getByRole("button", { name: "대화 메뉴 열기" }).click();
	const directions = page.getByRole("region", { name: "광림수도원 길찾기" });
	await expect(directions).toBeVisible();
	await expectPushedBesideDrawer(dialog);
	await page.keyboard.press("Escape");
	await expect(directions).toBeHidden();
	await expectPushReset(dialog);
	await expect(dialog).toBeVisible();

	await dialog.getByRole("button", { name: "전체 화면 닫기" }).click();
	await expect(dialog).toHaveCount(0);
	await expect(page.locator(".ob-chat-shell")).toBeVisible();
}

export async function confirmDeleteDialog(page: Page, slug: string) {
	const dialog = page.getByRole("dialog", { name: "폼을 삭제할까요?" });
	const confirmBtn = dialog.getByRole("button", { name: "영구 삭제" });
	const slugInput = dialog.getByPlaceholder(slug);
	await expect(confirmBtn).toBeDisabled();
	await slugInput.fill("wrong-slug");
	await expect(confirmBtn).toBeDisabled();
	await slugInput.fill(slug);
	await expect(confirmBtn).toBeEnabled();
	await confirmBtn.click();
	await expect(dialog).toHaveCount(0);
}

/** E2E 브라우저에 가짜 PushManager·Notification·ServiceWorker를 주입해 실제 구독 흐름을 검증한다 */
export async function mockBrowserPushSupport(page: Page) {
	// 65바이트 비압축 P-256 공개키(0x04...)와 16바이트 auth 더미 값 (E2E 전용)
	const dummyP256dh =
		"BB_eqr0Bh49gaioVpqJJpjHelx2eWM9psecGUflYCKyr2FM7Mfe9oiE4hssTe26qKqrp5JyqGZ18wPtsqyLUEv4";
	const dummyAuth = "AAAAAAAAAAAAAAAAAAAAAA";
	await page.addInitScript(
		({ auth, p256dh }) => {
			let activeSub: {
				endpoint: string;
				toJSON: () => {
					endpoint: string;
					keys: { auth: string; p256dh: string };
				};
				unsubscribe: () => Promise<boolean>;
			} | null = null;
			const createSub = () => ({
				endpoint: "https://fcm.googleapis.com/fcm/send/e2e-mock-device",
				toJSON: () => ({
					endpoint: "https://fcm.googleapis.com/fcm/send/e2e-mock-device",
					keys: { auth, p256dh },
				}),
				unsubscribe: () => {
					activeSub = null;
					return Promise.resolve(true);
				},
			});
			const registration = {
				pushManager: {
					getSubscription: () => Promise.resolve(activeSub),
					subscribe: () => {
						activeSub = createSub();
						return Promise.resolve(activeSub);
					},
				},
			};
			Object.defineProperty(window, "PushManager", {
				configurable: true,
				value: {},
			});
			let permission: NotificationPermission = "default";
			Object.defineProperty(window, "Notification", {
				configurable: true,
				value: {
					get permission() {
						return permission;
					},
					requestPermission: () => {
						permission = "granted";
						return Promise.resolve(permission);
					},
				},
			});
			Object.defineProperty(navigator, "serviceWorker", {
				configurable: true,
				value: {
					getRegistration: () => Promise.resolve(registration),
					ready: Promise.resolve(registration),
					register: () => Promise.resolve(registration),
				},
			});
		},
		{ auth: dummyAuth, p256dh: dummyP256dh },
	);
}

export async function assertAdminPushFlow(page: Page) {
	await expect(page.getByText(/웹 알림 구독 기기 [1-9]\d*대/u)).toBeVisible();
	await page.getByRole("button", { name: "웹푸시 보내기" }).click();
	const dialog = page.getByRole("dialog", { name: "웹푸시 알림 보내기" });
	await dialog.getByLabel("알림 내용").fill("수련회 집결 안내입니다.");
	await dialog.getByRole("button", { name: "발송 예약" }).click();
	await expect(dialog.getByRole("status")).toContainText(
		"웹푸시 발송을 예약했습니다",
	);
	await page.keyboard.press("Escape");
}

/** 키보드 높이(CSS px). 실제 키보드는 띄울 수 없어 resizes-content처럼 화면 높이를 이만큼 줄여 흉내 낸다 */
const SOFT_KEYBOARD_PX = 300;

/** 전체 화면 미리보기에서 입력창에 포커스 후 키보드가 열려도 입력창과 현재 질문이 키보드 위에 보이는지 확인 */
async function assertPreviewComposerAboveKeyboard(page: Page) {
	const viewport = { width: 390, height: 844 };
	await page.setViewportSize(viewport);
	await page.getByRole("button", { name: "전체 화면" }).click();
	const dialog = page.getByRole("dialog", { name: E2E_CHAT_DEFINITION.title });
	await dialog.getByRole("radio", { name: /전 일정 참석/u }).click();
	const input = dialog.locator("#chat-field-name");
	await input.focus();

	await page.setViewportSize({
		width: viewport.width,
		height: viewport.height - SOFT_KEYBOARD_PX,
	});
	const keyboardTop = viewport.height - SOFT_KEYBOARD_PX;
	await expect(dialog.locator(".ob-composer")).toBeInViewport({ ratio: 1 });
	// 현재 질문이 입력창 영역에 가려지지 않고 바로 위에 보여야 한다
	await expect(async () => {
		const gap = await page.evaluate(() => {
			const turn = document.querySelector('[role="dialog"] .ob-turn-enter');
			const dock = document.querySelector('[role="dialog"] .ob-composer-dock');
			if (!turn || !dock) {
				return -1;
			}
			return (
				dock.getBoundingClientRect().top - turn.getBoundingClientRect().bottom
			);
		});
		expect(gap).toBeGreaterThanOrEqual(0);
	}).toPass();
	// 화면 높이를 줄인 직후에는 배치가 아직 자리 잡는 중일 수 있어 자리 잡을 때까지 다시 잰다.
	// 소수점 렌더링 차이(1px 미만)는 허용한다
	await expect
		.poll(() =>
			dialog
				.locator(".ob-composer-dock")
				.evaluate((el) => el.getBoundingClientRect().bottom),
		)
		.toBeLessThanOrEqual(keyboardTop + 1);

	await page.setViewportSize(viewport);
	await dialog.getByRole("button", { name: "전체 화면 닫기" }).click();
	await expect(dialog).toHaveCount(0);
}

/** 미리보기를 기기 폭마다 전체 화면까지 확인하고, 모바일 키보드가 열렸을 때 입력창 배치를 확인한다 */
/** 작은 화면의 관리자 메뉴(왼쪽 서랍)도 상단 바와 본문을 함께 밀어낸다 */
async function assertAdminMenuPush(page: Page) {
	const body = page.locator("body");
	await page.getByRole("button", { name: "메뉴 열기", exact: true }).click();
	await expect(menuLink(page, "폼")).toBeVisible();
	// 같은 화면의 미리보기 대화 메뉴(다른 push 서랍)는 함께 열리지 않는다
	await expect(
		page.getByRole("region", { name: "광림수도원 길찾기" }),
	).toHaveCount(0);
	await expectPushedBesideDrawer(body);
	await page.keyboard.press("Escape");
	await expect(menuLink(page, "폼")).toBeHidden();
	await expectPushReset(body);
}

export async function assertPreviewAcrossViewports(page: Page) {
	// 같은 화면을 크기만 바꿔 차례로 확인하므로 순서대로 실행한다
	await assertPreviewResponsiveAndFullscreen(page, {
		name: "초소형 모바일",
		width: 320,
		height: 568,
	});
	await assertPreviewResponsiveAndFullscreen(page, {
		name: "모바일",
		width: 390,
		height: 844,
	});
	await assertAdminMenuPush(page);
	await assertPreviewResponsiveAndFullscreen(page, {
		name: "태블릿",
		width: 768,
		height: 1024,
	});
	await assertPreviewResponsiveAndFullscreen(page, {
		name: "데스크톱",
		width: 1280,
		height: 800,
	});
	await assertPreviewComposerAboveKeyboard(page);
}
