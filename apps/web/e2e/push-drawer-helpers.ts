import { expect } from "@playwright/test";
import type { Locator } from "@playwright/test";

/**
 * 밀어내기 서랍(push drawer) 확인 도구.
 * `scope`는 밀리는 화면을 품은 요소(페이지 body 또는 전체 화면 미리보기 창)다.
 */
interface PushLayout {
	drawerRight: number | null;
	pageLeft: number;
	translate: string;
}

function readPushLayout(scope: Locator): Promise<PushLayout> {
	return scope.evaluate((root) => {
		const outlet = root.querySelector<HTMLElement>("[data-slot=drawer-outlet]");
		const drawer = document.querySelector<HTMLElement>(
			"[data-slot=drawer-content]",
		);
		if (!outlet) {
			throw new Error("밀리는 화면(drawer-outlet)을 찾지 못했습니다");
		}
		return {
			drawerRight: drawer ? drawer.getBoundingClientRect().right : null,
			pageLeft: outlet.getBoundingClientRect().left,
			translate: getComputedStyle(outlet).translate,
		};
	});
}

/** 서랍이 열린 뒤 밀린 화면의 왼쪽 끝이 서랍 오른쪽 끝에 틈 없이 붙는다 (소수점 1px 허용) */
export async function expectPushedBesideDrawer(scope: Locator) {
	await expect(async () => {
		const open = await readPushLayout(scope);
		expect(open.drawerRight).not.toBeNull();
		expect(open.pageLeft).toBeGreaterThan(200);
		expect(
			Math.abs(open.pageLeft - (open.drawerRight ?? 0)),
		).toBeLessThanOrEqual(1);
	}).toPass();
}

/** 서랍이 닫히면 화면에 변형이 남지 않는다 (translate none: 고정 요소의 기준 상자도 그대로) */
export async function expectPushReset(scope: Locator, left = 0) {
	await expect(async () => {
		const closed = await readPushLayout(scope);
		expect(closed.translate).toBe("none");
		expect(Math.abs(closed.pageLeft - left)).toBeLessThanOrEqual(1);
	}).toPass();
}
