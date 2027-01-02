import { expect } from "@playwright/test";
import type { Locator, Page } from "@playwright/test";

/** 1x1 PNG. 배치 계산은 단위 시험이 보고, 여기서는 편집기 조작과 저장·인쇄 연결을 본다 */
export const PNG_BASE64 =
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const PNG = Buffer.from(PNG_BASE64, "base64");

function png(name: string) {
	return { buffer: PNG, mimeType: "image/png", name };
}

export async function pdfPages(page: Page) {
	const bytes = await page.pdf({ preferCSSPageSize: true });
	const pdf = bytes.toString("latin1");
	return {
		count: [...pdf.matchAll(/\/Type\s*\/Page\b/gu)].length,
		size: /\/MediaBox\s*\[0 0 (?<width>[\d.]+) (?<height>[\d.]+)\]/u.exec(pdf)
			?.groups,
	};
}

type Files = Parameters<Locator["setInputFiles"]>[0];

/** 올리기 버튼으로 파일을 고른다 */
export async function chooseFiles(page: Page, files: Files) {
	await openPanel(page, "이미지");
	const [chooser] = await Promise.all([
		page.waitForEvent("filechooser"),
		page.getByRole("button", { name: "이미지 올리기" }).click(),
	]);
	await chooser.setFiles(files);
}

/** 파일을 고르고, 놓는 법을 묻는 대화상자가 뜨면 돌려준다 */
export async function pickFiles(page: Page, ...names: string[]) {
	await chooseFiles(page, names.map(png));
	const dialog = page.getByRole("dialog", {
		name: `이미지 ${names.length}장 놓기`,
	});
	await expect(dialog).toBeVisible();
	return dialog;
}

/** 고른 대로 놓고 대화상자가 닫힐 때까지 기다린다 */
export async function placeFiles(dialog: Locator) {
	await dialog.getByRole("button", { name: "용지에 놓기" }).click();
	await expect(dialog).toBeHidden();
}

/** 이미지마다 한 면을 채우는 배치로 올린다 */
export async function upload(page: Page, ...names: string[]) {
	const dialog = await pickFiles(page, ...names);
	await dialog.getByRole("radio", { name: "같은 이미지" }).click();
	await placeFiles(dialog);
}

/** 설정 탭을 연다. 작은 화면에서 시트가 닫혀 있으면 아래 메뉴로 올린다 */
export async function openPanel(page: Page, name: string) {
	const tab = page.getByRole("tab", { exact: true, name });
	const trigger = page
		.getByRole("navigation", { name: "편집 메뉴" })
		.getByRole("button", { name });
	if (await tab.isVisible()) {
		await tab.click();
	} else if (await trigger.isVisible()) {
		await trigger.click();
	}
}

export function printButton(page: Page, sheets: number) {
	return page.getByRole("button", { name: `${sheets}장 인쇄하기` });
}

export function slot(page: Page, name: string) {
	return page.getByRole("button", { name: new RegExp(`^${name},`, "u") });
}

/** 칸 안에서 이미지가 놓인 가로 위치 (px) */
export async function imageLeft(page: Page, name: string) {
	const box = await slot(page, name).locator("img").boundingBox();
	return box?.x ?? Number.NaN;
}

/** CSS px를 mm로 */
export function mm(px = Number.NaN): number {
	return (px / 96) * 25.4;
}

/** 인쇄물의 칸 자리 (px). 화면이 스크롤되어 있을 수 있어 용지를 기준으로 잰다 */
export async function printedSlots(page: Page) {
	return await page.locator(".jwc-print-page > div").evaluateAll((slots) =>
		slots.map((element) => {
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
}

/** 숫자를 넣고 Enter로 적용한다 */
export async function setValue(page: Page, label: string, value: string) {
	const field = page.getByLabel(label, { exact: true });
	await field.fill(value);
	await field.press("Enter");
}

/** 편집기를 열고 저장한 작업을 불러올 때까지 기다린다 */
export async function openEditor(page: Page) {
	await page.goto("/lab/print");
	await expect(page.getByText("이 기기에 저장됨")).toBeAttached();
}
