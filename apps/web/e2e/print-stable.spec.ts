import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { openEditor, pdfPages, pickFiles, slot, upload } from "./print-helpers";

/** 작은 화면에서 스크롤하거나 입력해도 도구 줄과 탭이 제자리에 있는지 본다 */
const SCREEN = { height: 664, width: 390 };
const KEYBOARD = 280;

test.use({ hasTouch: true, isMobile: true, viewport: SCREEN });

const tools = (page: Page) => page.getByRole("region", { name: "편집 도구" });
const tabs = (page: Page) =>
	page.getByRole("navigation", { name: "편집 메뉴" });
const layoutPanel = (page: Page) => page.getByRole("region", { name: "용지" });

async function toolbarTop(page: Page) {
	const box = await tools(page).boundingBox();
	return box?.y;
}

async function edges(page: Page) {
	const top = await toolbarTop(page);
	const bottom = await tabs(page).boundingBox();
	const scroll = await page.evaluate(() => scrollY);
	return {
		bottom: (bottom?.y ?? 0) + (bottom?.height ?? 0),
		scroll,
		top,
	};
}

test("용지를 넘겨도 문서는 움직이지 않고 도구 줄과 탭이 제자리에 있다", async ({
	page,
}) => {
	await openEditor(page);
	await upload(page, "a.png", "b.png", "c.png", "d.png");
	const still = { bottom: SCREEN.height, scroll: 0, top: 0 };
	expect(await edges(page)).toStrictEqual(still);
	const first = slot(page, "1장 1번 칸");
	const before = await first.boundingBox();
	const client = await page.context().newCDPSession(page);
	await client.send("Input.synthesizeScrollGesture", {
		x: 195,
		y: 400,
		yDistance: -300,
	});
	const after = await first.boundingBox();
	expect(after?.y).toBeLessThan((before?.y ?? 0) - 200);
	expect(await edges(page)).toStrictEqual(still);
	expect(
		await page.evaluate(
			() => document.documentElement.scrollHeight - innerHeight,
		),
	).toBeLessThanOrEqual(0);
});

test("탭을 바꿔도 용지가 밀리지 않는다", async ({ page }) => {
	await openEditor(page);
	await upload(page, "a.png");
	const before = await slot(page, "1장 1번 칸").boundingBox();
	for (const name of ["배치", "용지", "이미지", "편집"]) {
		// oxlint-disable-next-line no-await-in-loop -- 탭은 차례로 눌러야 한다
		await tabs(page).getByRole("button", { name }).tap();
		// oxlint-disable-next-line no-await-in-loop -- 누른 뒤의 자리를 잰다
		expect(await slot(page, "1장 1번 칸").boundingBox()).toStrictEqual(before);
	}
});

test("키보드가 열려도 입력칸이 보이고, 값을 바꾸는 동안 키보드가 닫히지 않는다", async ({
	page,
}) => {
	await openEditor(page);
	await upload(page, "a.png");
	await tabs(page).getByRole("button", { name: "용지" }).tap();
	const field = page.getByLabel("네 변 여백", { exact: true });
	await field.tap();
	const visible = SCREEN.height - KEYBOARD;
	await page.setViewportSize({ height: visible, width: SCREEN.width });
	await expect(page.locator("html")).toHaveAttribute("data-keyboard");
	await expect(field).toBeInViewport({ ratio: 1 });
	const at = await field.boundingBox();
	await field.fill("7");
	await page.getByRole("button", { name: "네 변 여백 늘리기" }).tap();
	await expect(field).toHaveValue("8");
	await expect(field).toBeFocused();
	expect(await field.boundingBox()).toStrictEqual(at);
	expect(await toolbarTop(page)).toBe(0);
});

test("iOS처럼 보이는 영역만 줄고 밀려도 편집기가 그 안에 맞는다", async ({
	page,
}) => {
	await page.addInitScript(() => {
		const view = { height: 0, offsetTop: 0 };
		const fake = new EventTarget();
		Object.defineProperties(fake, {
			height: { get: () => view.height || innerHeight },
			offsetLeft: { get: () => 0 },
			offsetTop: { get: () => view.offsetTop },
			scale: { get: () => 1 },
			width: { get: () => innerWidth },
		});
		Object.defineProperty(window, "visualViewport", { value: fake });
		addEventListener("test:keyboard", () => {
			view.height = 384;
			view.offsetTop = 60;
			fake.dispatchEvent(new Event("resize"));
		});
	});
	await openEditor(page);
	await upload(page, "a.png");
	await tabs(page).getByRole("button", { name: "용지" }).tap();
	await page.getByLabel("네 변 여백", { exact: true }).tap();
	await page.evaluate(() => dispatchEvent(new Event("test:keyboard")));
	await expect.poll(() => toolbarTop(page)).toBe(60);
	const panel = await layoutPanel(page).last().boundingBox();
	expect((panel?.y ?? 0) + (panel?.height ?? 0)).toBeCloseTo(60 + 384, 0);
});

test("작은 화면에서 인쇄해도 모든 면이 한 쪽씩 나온다", async ({ page }) => {
	await openEditor(page);
	await upload(page, "a.png", "b.png", "c.png");
	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(3);
});

test("올리기 대화상자의 버튼은 이미지가 많아도 늘 보인다", async ({ page }) => {
	await openEditor(page);
	const names = Array.from({ length: 12 }, (_, index) => `${index + 1}.png`);
	const dialog = await pickFiles(page, ...names);
	await expect(
		dialog.getByRole("button", { name: "용지에 놓기" }),
	).toBeInViewport({ ratio: 1 });
});
