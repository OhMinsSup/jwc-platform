import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import {
	chooseFiles,
	mm,
	openEditor,
	openPanel,
	placeFiles,
	printedSlots,
	setValue,
	slot,
	upload,
} from "./print-helpers";

/** 잘리지 않는 처음 값, 초기화, 화질 바꾸기, 끌어다 놓기 안내 */

test.beforeEach(async ({ page }) => {
	await openEditor(page);
});

const warning = (page: Page) =>
	page.getByText("종이 가장자리가 잘려 인쇄될 수 있습니다");

test("처음 값으로 인쇄하면 프린터가 못 찍는 가장자리를 비운다", async ({
	page,
}) => {
	await upload(page, "page.png");
	await expect(warning(page)).toBeHidden();
	await page.emulateMedia({ media: "print" });
	const boxes = await printedSlots(page);
	expect(mm(boxes[0]?.left)).toBeCloseTo(5, 1);
	expect(mm(boxes[0]?.top)).toBeCloseTo(5, 1);
	expect(mm(boxes[1]?.right)).toBeCloseTo(297 - 5, 1);
});

test("여백이 모자라 잘릴 때만 알리고, 한 번에 여백을 둔다", async ({
	page,
}) => {
	await upload(page, "page.png");
	await openPanel(page, "여백");
	const margin = page.getByLabel("네 변 여백", { exact: true });
	await setValue(page, "네 변 여백", "0");
	await expect(warning(page)).toBeVisible();
	await page.getByRole("button", { name: "네 변에 5mm 여백 두기" }).click();
	await expect(warning(page)).toBeHidden();
	await expect(margin).toHaveValue("5");
	await page.getByRole("button", { name: "되돌리기" }).click();
	await expect(margin).toHaveValue("0");
});

test("값 하나나 묶음 전체를 처음 값으로 되돌린다", async ({ page }) => {
	await upload(page, "square.png");
	await openPanel(page, "여백");
	await setValue(page, "네 변 여백", "12");
	await setValue(page, "가운데 여백", "9");
	const margin = page.getByLabel("네 변 여백", { exact: true });
	const gap = page.getByLabel("가운데 여백", { exact: true });
	const reset = (name: string) =>
		page.getByRole("button", { exact: true, name: `${name} 초기화` });
	await reset("가운데 여백").click();
	await expect(gap).toHaveValue("0");
	await expect(margin).toHaveValue("12");
	await expect(reset("가운데 여백")).toBeDisabled();
	await reset("여백 모두").click();
	await expect(margin).toHaveValue("5");
	await expect(reset("여백 모두")).toBeDisabled();

	await slot(page, "1장 1번 칸").click();
	await setValue(page, "크기", "150");
	await setValue(page, "각도", "30");
	await reset("각도").click();
	await expect(page.getByLabel("각도", { exact: true })).toHaveValue("0");
	await expect(page.getByLabel("크기", { exact: true })).toHaveValue("150");
	await reset("고른 이미지 모두").click();
	await expect(page.getByLabel("크기", { exact: true })).toHaveValue("100");
});

/** JPEG 머리 바로 뒤에 넣는 EXIF. 휴대폰을 세워 찍은 사진처럼 "오른쪽으로 90도 돌려 보기"(6)만 적는다 */
const TURNED_EXIF = Buffer.from(
	"ffe1002245786966000049492a0008000000010012010300010000000600000000000000",
	"hex",
);

/** 3000×4200 사진. 왼쪽 위 모서리만 빨강이라 방향이 바뀌면 알 수 있다 */
async function photo(page: Page, exif = Buffer.alloc(0)) {
	const url = await page.evaluate(() => {
		const canvas = document.createElement("canvas");
		canvas.width = 3000;
		canvas.height = 4200;
		const context = canvas.getContext("2d");
		if (context) {
			for (let index = 0; index < 6000; index += 1) {
				context.fillStyle = `hsl(${(index * 47) % 360} 70% 50%)`;
				context.fillRect((index * 977) % 3000, (index * 613) % 4200, 90, 60);
			}
			context.fillStyle = "rgb(255 0 0)";
			context.fillRect(0, 0, 600, 600);
		}
		return canvas.toDataURL("image/jpeg", 0.98);
	});
	const jpeg = Buffer.from(url.slice(url.indexOf(",") + 1), "base64");
	return {
		buffer: Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)]),
		mimeType: "image/jpeg",
		name: "photo.jpg",
	};
}

/** 첫 칸 이미지의 크기와 두 윗모서리가 빨강인지 */
async function shown(page: Page) {
	return await slot(page, "1장 1번 칸")
		.locator("img")
		.evaluate((image: HTMLImageElement) => {
			const { naturalHeight: height, naturalWidth: width } = image;
			const context = new OffscreenCanvas(1, 1).getContext("2d");
			const isRed = (x: number) => {
				context?.drawImage(image, -x, -width / 50);
				const [red = 0, green = 255] =
					context?.getImageData(0, 0, 1, 1).data ?? [];
				return red > 240 && green < 20;
			};
			return {
				height,
				redLeft: isRed(width / 50),
				redRight: isRed(width - width / 50),
				width,
			};
		});
}

async function shownWidth(page: Page) {
	const { width } = await shown(page);
	return width;
}

test("큰 이미지는 워커에서 고른 화질로 줄이고, 원본으로 되돌릴 수 있다", async ({
	page,
}) => {
	const workers: string[] = [];
	page.on("worker", (worker) => workers.push(worker.url()));
	await chooseFiles(page, await photo(page));
	await placeFiles(page.getByRole("dialog", { name: "이미지 1장 놓기" }));
	await expect.poll(() => shownWidth(page)).toBe(1792);
	expect(workers).toHaveLength(1);

	await openPanel(page, "용지");
	await expect(page.getByText(/^이미지 용량 .+MB → .+MB$/u)).toBeVisible();
	await page.getByRole("radio", { name: "가볍게" }).click();
	await expect.poll(() => shownWidth(page)).toBe(896);
	const original = page.getByRole("radio", { name: "원본" });
	const sources = await original.evaluate(async (radio: HTMLElement) => {
		radio.click();
		// oxlint-disable-next-line promise/avoid-new -- 새로 만들기를 시작하기 전의 첫 화면을 본다
		await new Promise(requestAnimationFrame);
		return [".jwc-print-page img", "[aria-label^='1장 1번 칸'] img"].map(
			(selector) => document.querySelector(selector)?.getAttribute("src"),
		);
	});
	expect(sources[0]).not.toBe(sources[1]);
	await expect.poll(() => shownWidth(page)).toBe(3000);
});

test("세워 찍은 휴대폰 사진도 줄인 뒤에 방향이 그대로다", async ({ page }) => {
	await chooseFiles(page, await photo(page, TURNED_EXIF));
	await placeFiles(page.getByRole("dialog", { name: "이미지 1장 놓기" }));
	await expect.poll(() => shownWidth(page)).toBeLessThan(4200);
	const { height, redLeft, redRight, width } = await shown(page);
	expect(width / height).toBeCloseTo(4200 / 3000, 2);
	expect({ redLeft, redRight }).toStrictEqual({
		redLeft: false,
		redRight: true,
	});
});

test("워커를 쓸 수 없는 브라우저에서는 원본을 그대로 쓴다", async ({
	page,
}) => {
	await page.addInitScript(() => {
		Reflect.deleteProperty(window, "Worker");
	});
	await openEditor(page);
	await chooseFiles(page, await photo(page));
	await placeFiles(page.getByRole("dialog", { name: "이미지 1장 놓기" }));
	await openPanel(page, "용지");
	await page.getByRole("radio", { name: "가볍게" }).click();
	await expect(page.getByText("이 기기에 저장됨")).toBeVisible();
	await page.waitForTimeout(600);
	expect(await shownWidth(page)).toBe(3000);
});

test("파일을 끌고 들어오면 놓을 수 있다고 알리고, 나가면 사라진다", async ({
	page,
}) => {
	const overlay = page.getByText("여기에 놓으면 이미지를 올립니다");
	const drag = async (type: "dragenter" | "dragleave" | "dragover") =>
		await page.evaluate((kind) => {
			const transfer = new DataTransfer();
			transfer.items.add(new File(["x"], "a.png", { type: "image/png" }));
			document.body.dispatchEvent(
				new DragEvent(kind, {
					bubbles: true,
					cancelable: true,
					dataTransfer: transfer,
				}),
			);
		}, type);
	await expect(overlay).toBeHidden();
	await drag("dragenter");
	await drag("dragover");
	await expect(overlay).toBeVisible();
	await drag("dragleave");
	await expect(overlay).toBeHidden();
});
