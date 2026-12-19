import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { E2E_CHAT_DEFINITION, E2E_CHAT_FORM } from "./fixture";

interface A11yAuditSnapshot {
	h1Count: number;
	mainCount: number;
	namelessControls: string[];
	positiveTabIndexCount: number;
	viewportBlocksZoom: boolean;
}

/** WCAG 2.2 핵심 구조·이름·확대·키보드 순서를 DOM에서 검증한다 */
function auditPageAccessibility(page: Page): Promise<A11yAuditSnapshot> {
	return page.evaluate(() => {
		// oxlint-disable-next-line unicorn/consistent-function-scoping -- page.evaluate는 브라우저로 직렬화되므로 내부 함수여야 한다
		const isInA11yTree = (el: HTMLElement) => {
			if (el.closest('[aria-hidden="true"]') !== null) {
				return false;
			}
			const style = window.getComputedStyle(el);
			return style.display !== "none" && style.visibility !== "hidden";
		};
		// oxlint-disable-next-line unicorn/consistent-function-scoping -- 위와 같은 이유로 page.evaluate 내부에 둔다
		const hasLabel = (el: HTMLElement) => {
			const id = el.getAttribute("id");
			const direct =
				el.getAttribute("aria-label") ??
				el.getAttribute("aria-labelledby") ??
				el.textContent;
			if (direct && direct.trim() !== "") {
				return true;
			}
			const forLabel = id
				? document.querySelector(`label[for="${CSS.escape(id)}"]`)
				: null;
			return Boolean(forLabel ?? el.closest("label"));
		};
		const viewport =
			document
				.querySelector('meta[name="viewport"]')
				?.getAttribute("content") ?? "";
		const controls = [
			...document.querySelectorAll<HTMLElement>(
				'a[href], button, input:not([type="hidden"]), select, textarea',
			),
		];
		const namelessControls = controls
			.filter((el) => isInA11yTree(el) && !hasLabel(el))
			.map((el) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}`);
		const positiveTabIndexCount = [
			...document.querySelectorAll<HTMLElement>("[tabindex]"),
		].filter((el) => Number(el.getAttribute("tabindex")) > 0).length;
		return {
			h1Count: document.querySelectorAll("h1").length,
			mainCount: document.querySelectorAll("main").length,
			namelessControls,
			positiveTabIndexCount,
			viewportBlocksZoom:
				/user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\.0)?\b/iu.test(
					viewport,
				),
		};
	});
}

test.describe("접근성(WCAG 2.2) 구조·키보드·라이브 리전", () => {
	test("공개 홈·채팅 폼·관리자 로그인은 랜드마크·제목·접근 가능한 이름·확대 허용을 지킨다", async ({
		page,
	}) => {
		const routes = ["/", `/f/${E2E_CHAT_FORM.slug}`, "/admin/login"];
		for (const path of routes) {
			// oxlint-disable-next-line no-await-in-loop -- 단일 페이지에서 순차 탐색하며 각 경로를 검사한다
			await page.goto(path);
			// oxlint-disable-next-line no-await-in-loop -- 위와 같은 이유로 순차 대기
			await page.waitForLoadState("networkidle");
			// oxlint-disable-next-line no-await-in-loop -- 위와 같은 이유로 순차 감사
			const audit = await auditPageAccessibility(page);
			expect(audit.mainCount, `${path} main 랜드마크`).toBe(1);
			expect(audit.h1Count, `${path} h1 제목`).toBe(1);
			expect(audit.namelessControls, `${path} 이름 없는 컨트롤`).toStrictEqual(
				[],
			);
			expect(audit.positiveTabIndexCount, `${path} 양수 tabindex`).toBe(0);
			expect(audit.viewportBlocksZoom, `${path} 확대 차단 금지`).toBe(false);
		}
	});

	test("홈의 건너뛰기 링크와 SPA 전환 후 본문 포커스·라이브 알림이 동작한다", async ({
		page,
	}) => {
		await page.goto("/");
		await page.waitForLoadState("networkidle");
		await page.keyboard.press("Tab");
		const skipLink = page.getByRole("link", { name: "본문으로 건너뛰기" });
		await expect(skipLink).toBeFocused();
		await skipLink.click();
		await expect(page.locator("#main-content")).toBeFocused();

		await page
			.getByRole("link", { name: E2E_CHAT_DEFINITION.title })
			.first()
			.click();
		await expect(
			page.getByRole("heading", { level: 1, name: E2E_CHAT_DEFINITION.title }),
		).toBeVisible();
		await expect(page.locator('[data-slot="route-announcer"]')).toContainText(
			"페이지로 이동했습니다.",
		);
	});

	test("채팅 메뉴 서랍 버튼은 aria-expanded와 aria-haspopup을 알리고 Escape로 닫힌다", async ({
		page,
	}) => {
		await page.goto(`/f/${E2E_CHAT_FORM.slug}`);
		await page.waitForLoadState("networkidle");
		const trigger = page.getByRole("button", { name: "대화 메뉴 열기" });
		await expect(trigger).toHaveAttribute("aria-haspopup", "dialog");
		await expect(trigger).toHaveAttribute("aria-expanded", "false");
		await trigger.click();
		await expect(trigger).toHaveAttribute("aria-expanded", "true");
		await page.keyboard.press("Escape");
		await expect(trigger).toHaveAttribute("aria-expanded", "false");
	});
});
