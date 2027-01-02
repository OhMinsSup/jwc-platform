import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

/** 1x1 PNG. 배치 계산은 단위 시험이 보고, 여기서는 편집기 조작과 저장·인쇄 연결을 본다 */
const PNG = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
	"base64",
);

function png(name: string) {
	return { buffer: PNG, mimeType: "image/png", name };
}

/** A4 가로(mm)를 CSS px로 */
const A4_LANDSCAPE = { width: (297 / 25.4) * 96, height: (210 / 25.4) * 96 };

async function pdfPages(page: Page) {
	const bytes = await page.pdf({ preferCSSPageSize: true });
	const pdf = bytes.toString("latin1");
	return {
		count: [...pdf.matchAll(/\/Type\s*\/Page\b/gu)].length,
		size: /\/MediaBox\s*\[0 0 (?<width>[\d.]+) (?<height>[\d.]+)\]/u.exec(pdf)
			?.groups,
	};
}

async function upload(page: Page, ...names: string[]) {
	await page
		.getByLabel("이미지 올리기", { exact: true })
		.setInputFiles(names.map(png));
}

function printButton(page: Page, sheets: number) {
	return page.getByRole("button", { name: `${sheets}장 인쇄하기` });
}

function slot(page: Page, name: string) {
	return page.getByRole("button", { name: new RegExp(`^${name},`, "u") });
}

/** 칸 안에서 이미지가 놓인 가로 위치 (px) */
async function imageLeft(page: Page, name: string) {
	const box = await slot(page, name).locator("img").boundingBox();
	return box?.x ?? Number.NaN;
}

test.beforeEach(async ({ page }) => {
	await page.goto("/lab/print");
	await expect(page.getByText("이 기기에 저장됨")).toBeVisible();
});

test("이미지를 올리면 A4 가로 한 장에 2개가 여백 없이 나온다", async ({
	page,
}) => {
	await upload(page, "poster.png");
	await expect(printButton(page, 1)).toBeVisible();

	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(1);
	expect(Number(pdf.size?.width)).toBeCloseTo((297 / 25.4) * 72, -0.5);
	expect(Number(pdf.size?.height)).toBeCloseTo((210 / 25.4) * 72, -0.5);

	await page.emulateMedia({ media: "print" });
	await expect(page.getByRole("heading", { level: 1 })).toBeHidden();
	const printed = page.locator(".jwc-print-page > div");
	await expect(printed).toHaveCount(2);
	const boxes = await printed.evaluateAll((images) =>
		images.map((image) => {
			const { height, width, x, y } = image.getBoundingClientRect();
			return { height, width, x, y };
		}),
	);
	const half = A4_LANDSCAPE.width / 2;
	for (const [index, box] of boxes.entries()) {
		expect(box.x).toBeCloseTo(half * index, 0);
		expect(box.y).toBe(0);
		expect(box.width).toBeCloseTo(half, 0);
		expect(box.height).toBeCloseTo(A4_LANDSCAPE.height, 0);
	}
});

/** CSS px를 mm로 */
function mm(px = Number.NaN): number {
	return (px / 96) * 25.4;
}

/** 숫자를 넣고 Enter로 적용한다 */
async function setValue(page: Page, label: string, value: string) {
	const field = page.getByLabel(label, { exact: true });
	await field.fill(value);
	await field.press("Enter");
}

test("용지를 돌리고 칸을 늘리면 인쇄물도 세로 한 장이 된다", async ({
	page,
}) => {
	await upload(page, "poster.png");
	await page.getByRole("radio", { name: "세로" }).click();
	await expect(page.getByLabel("세로 칸", { exact: true })).toHaveValue("2");
	await setValue(page, "가로 칸", "2");
	await expect(slot(page, "1장 4번 칸")).toBeVisible();
	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(1);
	expect(Number(pdf.size?.height)).toBeGreaterThan(Number(pdf.size?.width));
});

test("여백과 간격을 소수 mm로 넣으면 인쇄 자리에 그대로 반영된다", async ({
	page,
}) => {
	await upload(page, "poster.png");
	await setValue(page, "네 변 여백", "4.5");
	await setValue(page, "왼쪽 여백", "12.25");
	await setValue(page, "가로 간격", "9");
	await expect(page.getByLabel("네 변 여백")).toHaveAttribute(
		"placeholder",
		"섞임",
	);
	await page.emulateMedia({ media: "print" });
	const boxes = await page
		.locator(".jwc-print-page > div")
		.evaluateAll((slots) =>
			slots.map((element) => {
				// 화면이 스크롤되어 있을 수 있어 용지를 기준으로 잰다
				const sheet = element.parentElement?.getBoundingClientRect();
				const { left, right, top } = element.getBoundingClientRect();
				const x = sheet?.left ?? 0;
				return {
					left: left - x,
					right: right - x,
					top: top - (sheet?.top ?? 0),
				};
			}),
		);
	expect(mm(boxes[0]?.left)).toBeCloseTo(12.25, 1);
	expect(mm(boxes[0]?.top)).toBeCloseTo(4.5, 1);
	expect(mm((boxes[1]?.left ?? 0) - (boxes[0]?.right ?? 0))).toBeCloseTo(9, 1);
	expect(mm(boxes[1]?.right)).toBeCloseTo(297 - 4.5, 1);
});

test("위치·각도·확대를 숫자로 넣고, 잘못된 값은 되돌린다", async ({ page }) => {
	await upload(page, "square.png");
	await slot(page, "1장 1번 칸").click();
	await setValue(page, "각도", "-12.5");
	await expect(page.getByLabel("각도", { exact: true })).toHaveValue("347.5");
	await setValue(page, "확대", "99999");
	await expect(page.getByLabel("확대", { exact: true })).toHaveValue("1000");
	await setValue(page, "확대", "abc");
	await expect(page.getByLabel("확대", { exact: true })).toHaveValue("1000");

	const offset = page.getByLabel("가로 위치", { exact: true });
	await setValue(page, "가로 위치", "3.5");
	await offset.press("ArrowUp");
	await offset.press("Alt+ArrowUp");
	await expect(offset).toHaveValue("4.6");
	await page.keyboard.press("ControlOrMeta+z");
	await expect(offset).toHaveValue("3.5");
});

test("입력하던 값은 다른 칸을 눌러도 원래 칸에 적용된다", async ({ page }) => {
	await upload(page, "square.png");
	await slot(page, "1장 1번 칸").click();
	await page.getByLabel("각도", { exact: true }).fill("30");
	await slot(page, "1장 2번 칸").click();
	await expect(page.getByLabel("각도", { exact: true })).toHaveValue("0");
	await slot(page, "1장 1번 칸").click();
	await expect(page.getByLabel("각도", { exact: true })).toHaveValue("30");
});

test("끌어서 옮긴 칸만 바뀌고, 한 번에 되돌리고 다시 실행한다", async ({
	page,
}) => {
	await upload(page, "square.png");
	const target = slot(page, "1장 1번 칸");
	const start = await imageLeft(page, "1장 1번 칸");
	const other = await imageLeft(page, "1장 2번 칸");
	await target.hover();
	await page.mouse.down();
	const box = await target.boundingBox();
	const x = (box?.x ?? 0) + (box?.width ?? 0) / 2;
	const y = (box?.y ?? 0) + (box?.height ?? 0) / 2;
	await page.mouse.move(x + 10, y);
	await page.mouse.move(x + 20, y, { steps: 4 });
	await page.mouse.up();

	await expect(target).toHaveAttribute("aria-pressed", "true");
	expect(await imageLeft(page, "1장 1번 칸")).toBeCloseTo(start + 20, 0);
	expect(await imageLeft(page, "1장 2번 칸")).toBeCloseTo(other, 0);

	await page.keyboard.press("ControlOrMeta+z");
	expect(await imageLeft(page, "1장 1번 칸")).toBeCloseTo(start, 0);
	await page.getByRole("button", { name: "다시 실행" }).click();
	expect(await imageLeft(page, "1장 1번 칸")).toBeCloseTo(start + 20, 0);
});

test("키보드로 확대·이동·비우기를 하고 보관함에서 다시 놓는다", async ({
	page,
}) => {
	await upload(page, "square.png");
	const target = slot(page, "1장 1번 칸");
	await target.focus();
	await page.keyboard.press("Enter");
	await page.keyboard.press("+");
	await expect(page.getByLabel("확대", { exact: true })).toHaveValue("110");
	const before = await imageLeft(page, "1장 1번 칸");
	await page.keyboard.press("Shift+ArrowRight");
	expect(await imageLeft(page, "1장 1번 칸")).toBeGreaterThan(before);

	await page.keyboard.press("Delete");
	await expect(target).toHaveAccessibleName("1장 1번 칸, 비어 있음");
	await page.getByRole("button", { name: "square.png 칸에 놓기" }).click();
	await expect(target).toHaveAccessibleName("1장 1번 칸, square.png");
});

test("보관함 이미지를 끌어 다른 칸에 놓는다", async ({ page }) => {
	// 누른 채로 화면이 스크롤되면 Chromium이 끌기를 시작하지 않는다. 두 자리가 함께 보이게 한다
	await page.setViewportSize({ width: 1280, height: 1100 });
	await upload(page, "a.png", "b.png");
	await page
		.getByRole("button", { name: "b.png 칸에 놓기" })
		.dragTo(slot(page, "1장 2번 칸"));
	await expect(slot(page, "1장 2번 칸")).toHaveAccessibleName(
		"1장 2번 칸, b.png",
	);
	await expect(slot(page, "1장 1번 칸")).toHaveAccessibleName(
		"1장 1번 칸, a.png",
	);
});

test("차례대로 놓고, 장을 더하고 빼면 인쇄 장수가 맞게 바뀐다", async ({
	page,
}) => {
	await upload(page, "a.png", "b.png", "c.png");
	await expect(printButton(page, 3)).toBeVisible();
	await page.getByRole("radio", { name: "차례대로" }).click();
	await expect(printButton(page, 2)).toBeVisible();

	await page.getByRole("button", { name: "빈 장 추가" }).click();
	await expect(slot(page, "3장 1번 칸")).toBeVisible();
	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(2);

	await page.getByRole("button", { name: "1장 삭제" }).click();
	await expect(printButton(page, 1)).toBeVisible();
});

test("4장을 소책자로 놓으면 양면 한 장이 되고, 차례를 바꾸면 쪽도 바뀐다", async ({
	page,
}) => {
	await upload(page, "1.png", "2.png", "3.png", "4.png");
	await page.getByRole("radio", { name: "소책자" }).click();
	await expect(
		page.getByRole("button", { name: "양면 1장 인쇄하기" }),
	).toBeVisible();
	await expect(page.getByRole("note")).toContainText("짧은 쪽으로 넘기기");
	await expect(slot(page, "1장 앞면 1번 칸")).toHaveAccessibleName(/4\.png$/u);
	await expect(slot(page, "1장 앞면 2번 칸")).toHaveAccessibleName(/1\.png$/u);
	await expect(slot(page, "1장 뒷면 1번 칸")).toHaveAccessibleName(/2\.png$/u);
	await expect(slot(page, "1장 뒷면 2번 칸")).toHaveAccessibleName(/3\.png$/u);
	const pdf = await pdfPages(page);
	expect(pdf.count).toBe(2);

	await page.getByRole("button", { name: "1.png 뒤로" }).click();
	await expect(slot(page, "1장 앞면 2번 칸")).toHaveAccessibleName(/2\.png$/u);
	await expect(
		page.getByRole("button", { name: "2.png 앞으로" }),
	).toBeDisabled();
	await page.getByRole("button", { name: "되돌리기" }).click();
	await expect(slot(page, "1장 앞면 2번 칸")).toHaveAccessibleName(/1\.png$/u);
});

test("보관함 안에서 끌어 차례를 바꾸고, 양면이면 종이 수를 앞뒤로 센다", async ({
	page,
}) => {
	await page.setViewportSize({ width: 1280, height: 1100 });
	await upload(page, "a.png", "b.png");
	await page
		.getByRole("button", { name: "b.png 칸에 놓기" })
		.dragTo(page.getByRole("button", { name: "a.png 칸에 놓기" }));
	await expect(slot(page, "1장 1번 칸")).toHaveAccessibleName(/b\.png$/u);
	await expect(printButton(page, 2)).toBeVisible();
	await page.getByRole("radio", { name: "양면" }).click();
	await expect(printButton(page, 1)).toBeVisible();
	await expect(slot(page, "1장 뒷면 1번 칸")).toHaveAccessibleName(/a\.png$/u);
});

test("새로고침해도 이미지와 편집이 그대로 남는다", async ({ page }) => {
	await upload(page, "square.png");
	await slot(page, "1장 1번 칸").click();
	await page.getByRole("button", { name: "90° 돌리기" }).click();
	await expect(page.getByText("이 기기에 저장됨")).toBeVisible();

	await page.reload();
	const restored = slot(page, "1장 1번 칸").locator("img");
	await expect(restored).toHaveAttribute("style", /rotate\(90deg\)/u);
	await expect
		.poll(() =>
			restored.evaluate((image: HTMLImageElement) => image.naturalWidth),
		)
		.toBe(1);
});

test("그릴 수 없는 파일은 이름과 함께 알린다", async ({ page }) => {
	await page.getByLabel("이미지 올리기", { exact: true }).setInputFiles({
		buffer: Buffer.from("not an image"),
		mimeType: "image/png",
		name: "broken.png",
	});
	await expect(page.getByRole("alert")).toContainText("broken.png");
	await expect(
		page.getByRole("button", { name: "인쇄하기", exact: true }),
	).toBeDisabled();
});
