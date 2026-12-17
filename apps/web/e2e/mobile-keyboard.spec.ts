import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { E2E_CHAT_FORM } from "./fixture";

/**
 * 모바일 화면 키보드가 열려도 대화 입력창과 지금 질문이 키보드 위에 보이는지 확인한다.
 * 실제 키보드는 띄울 수 없어 브라우저마다 다른 두 방식을 흉내 낸다.
 * - Android(`interactive-widget=resizes-content`): 화면 높이 자체가 키보드만큼 준다.
 * - iOS Safari: 화면 높이는 그대로, 보이는 영역(visual viewport)만 줄고 위로 밀린다.
 */
const FORM_PATH = `/f/${E2E_CHAT_FORM.slug}`;

interface Layout {
	dockBottom: number;
	dockTop: number;
	turnBottom: number;
	turnTop: number;
}

async function readLayout(page: Page): Promise<Layout> {
	const [turn, dock] = await Promise.all([
		page.locator(".ob-turn-enter").boundingBox(),
		page.locator(".ob-composer-dock").boundingBox(),
	]);
	if (!turn || !dock) {
		throw new Error("지금 질문 또는 입력창을 찾지 못했습니다");
	}
	return {
		dockBottom: dock.y + dock.height,
		dockTop: dock.y,
		turnBottom: turn.y + turn.height,
		turnTop: turn.y,
	};
}

/** 입력창 전체가 보이는 영역 안에 있고, 지금 질문이 입력창에 가려지지 않고 그 위에 보인다 (1px 미만 소수점 차이 허용) */
async function expectComposerAndTurnVisible(
	page: Page,
	visible: { bottom: number; top: number },
) {
	await expect(async () => {
		const layout = await readLayout(page);
		expect(layout.dockBottom).toBeLessThanOrEqual(visible.bottom + 1);
		expect(layout.turnBottom).toBeLessThanOrEqual(layout.dockTop + 1);
		expect(layout.turnTop).toBeGreaterThanOrEqual(visible.top - 1);
	}).toPass();
}

/** 대화를 장문 질문(요청 사항)까지 진행해 스크롤이 길어진 상태를 만든다 */
async function answerUntilMemo(page: Page) {
	await page.goto(FORM_PATH);
	await page.waitForLoadState("networkidle");
	await page.getByRole("radio", { name: /전 일정 참석/u }).click();
	await page.locator("#chat-field-name").fill("홍길동");
	await page.getByRole("button", { name: "답변 보내기" }).click();
	await page.locator("#chat-field-phone").fill("010-1234-5678");
	await page.getByRole("button", { name: "답변 보내기" }).click();
	await expect(page.locator("#chat-field-pickup_at")).toBeVisible();
	await page.getByRole("button", { name: "건너뛰기" }).click();
	await expect(page.locator("#chat-field-memo")).toBeVisible();
}

test.describe("Android: 키보드만큼 화면이 줄어드는 브라우저", () => {
	const SCREEN = { width: 320, height: 568 };
	const KEYBOARD = 260;

	test.use({ hasTouch: true, isMobile: true, viewport: SCREEN });

	test("좁은 화면에서 대화가 길어져도 장문 입력창과 지금 질문이 키보드 위에 보인다", async ({
		page,
	}) => {
		await answerUntilMemo(page);
		await page.locator("#chat-field-memo").focus();
		await page.setViewportSize({
			width: SCREEN.width,
			height: SCREEN.height - KEYBOARD,
		});
		await expectComposerAndTurnVisible(page, {
			top: 0,
			bottom: SCREEN.height - KEYBOARD,
		});
	});

	test("답을 보내도 키보드가 닫혔다 열리지 않고 다음 입력창으로 바로 이어진다", async ({
		page,
	}) => {
		await page.goto(FORM_PATH);
		await page.waitForLoadState("networkidle");
		await page.getByRole("radio", { name: /전 일정 참석/u }).click();
		const name = page.locator("#chat-field-name");
		await name.focus();
		await page.setViewportSize({
			width: SCREEN.width,
			height: SCREEN.height - KEYBOARD,
		});
		await expect(page.locator("html")).toHaveAttribute("data-keyboard");
		await name.fill("홍길동");
		// 키보드 열림 표시(data-keyboard)가 한 번이라도 빠지면 실제 기기에서는 키보드가 닫혔다 열리며 화면이 출렁인다
		await page.evaluate(() => {
			const drops = { count: 0 };
			Object.defineProperty(window, "__keyboardDrops", { value: drops });
			new MutationObserver(() => {
				if (document.documentElement.dataset.keyboard === undefined) {
					drops.count += 1;
				}
			}).observe(document.documentElement, {
				attributeFilter: ["data-keyboard"],
			});
		});

		await page.getByRole("button", { name: "답변 보내기" }).click();

		await expect(page.locator("#chat-field-phone")).toBeFocused();
		const drops = await page.evaluate(() => {
			const counter: unknown = Reflect.get(window, "__keyboardDrops");
			return typeof counter === "object" && counter !== null
				? Number(Reflect.get(counter, "count"))
				: -1;
		});
		expect(drops).toBe(0);
	});

	test("키보드가 닫히면 상단 머리가 다시 고정된다", async ({ page }) => {
		await answerUntilMemo(page);
		const memo = page.locator("#chat-field-memo");
		await memo.focus();
		const html = page.locator("html");
		await page.setViewportSize({
			width: SCREEN.width,
			height: SCREEN.height - KEYBOARD,
		});
		await expect(html).toHaveAttribute("data-keyboard");
		await expect(page.locator(".ob-header")).toHaveCSS("position", "relative");

		await page.setViewportSize(SCREEN);
		await memo.blur();
		await expect(html).not.toHaveAttribute("data-keyboard");
		await expect(page.locator(".ob-header")).toHaveCSS("position", "sticky");
	});
});

test.describe("iOS: 화면은 그대로, 보이는 영역만 줄고 밀리는 브라우저", () => {
	const SCREEN = { width: 390, height: 844 };
	const KEYBOARD = 300;

	test.use({ hasTouch: true, isMobile: true, viewport: SCREEN });

	/** 페이지 스크립트보다 먼저 visualViewport를 조종 가능한 대역으로 바꾼다 */
	test.beforeEach(async ({ page }) => {
		await page.addInitScript(() => {
			const state = { height: 0, offsetTop: 0 };
			const fake = new EventTarget();
			Object.defineProperties(fake, {
				height: { get: () => state.height || window.innerHeight },
				offsetLeft: { get: () => 0 },
				offsetTop: { get: () => state.offsetTop },
				scale: { get: () => 1 },
				width: { get: () => window.innerWidth },
			});
			Object.defineProperty(window, "visualViewport", {
				configurable: true,
				value: fake,
			});
			Object.defineProperty(window, "__openIosKeyboard", {
				value: (height: number, offsetTop: number) => {
					state.height = height;
					state.offsetTop = offsetTop;
					fake.dispatchEvent(new Event("resize"));
				},
			});
		});
	});

	for (const pan of [0, 100]) {
		test(`키보드가 페이지를 ${pan}px 밀어 올려도 장문 입력창과 지금 질문이 보인다`, async ({
			page,
		}) => {
			await answerUntilMemo(page);
			await page.locator("#chat-field-memo").focus();
			const visibleHeight = SCREEN.height - KEYBOARD;
			await page.evaluate(
				([height, offsetTop]) => {
					const open: unknown = Reflect.get(window, "__openIosKeyboard");
					if (typeof open === "function") {
						Reflect.apply(open, window, [height, offsetTop]);
					}
				},
				[visibleHeight, pan] as const,
			);
			await expect(page.locator("html")).toHaveAttribute("data-keyboard");
			await expectComposerAndTurnVisible(page, {
				top: pan,
				bottom: pan + visibleHeight,
			});
		});
	}
});
