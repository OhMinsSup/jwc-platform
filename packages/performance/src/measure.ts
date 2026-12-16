import {
	PLAYWRIGHT_LOCALE,
	PLAYWRIGHT_TIMEZONE,
} from "@jwc/playwright-config/base";
import { expect } from "@playwright/test";
import type {
	Browser,
	BrowserContext,
	BrowserContextOptions,
	Page,
} from "@playwright/test";

import { diagnostics } from "./diagnostics";
import { observe, throttle } from "./metrics";

const SETTLE_MS = 750;

export interface MeasureTarget {
	heading: string;
	name: string;
	path: string;
	requiresInp: boolean;
	status?: number;
}

export interface MeasureOptions {
	contextOptions: BrowserContextOptions;
	interact: (page: Page) => Promise<void>;
	origin: string;
	setupContext?: (context: BrowserContext) => Promise<void>;
}

export async function measurePageSample(
	browser: Browser,
	target: MeasureTarget,
	options: MeasureOptions,
) {
	const context = await browser.newContext({
		...options.contextOptions,
		baseURL: options.origin,
		locale: PLAYWRIGHT_LOCALE,
		timezoneId: PLAYWRIGHT_TIMEZONE,
	});
	const metrics = await observe(context, options.origin, target.path);
	const errors: string[] = [];
	context.setDefaultTimeout(15_000);
	context.setDefaultNavigationTimeout(30_000);
	try {
		const page = await openMeasuredPage(context, target, options, errors);
		const loading = await diagnostics(page);
		await options.interact(page);
		await page.waitForTimeout(SETTLE_MS);
		await page.goto("about:blank");
		// 문서를 떠나는 링크 클릭은 다음 paint가 없어 INP가 보고되지 않을 수 있다. 0으로 만들지 않는다.
		const requiredMetrics = target.requiresInp
			? ["LCP", "CLS", "INP"]
			: ["LCP", "CLS"];
		await expect
			.poll(() => Object.keys(metrics))
			.toEqual(expect.arrayContaining(requiredMetrics));
		expect(errors, target.name).toEqual([]);
		return {
			metrics,
			loading,
			errors,
			requiresInp: target.requiresInp,
		};
	} finally {
		await context.close();
	}
}

async function openMeasuredPage(
	context: BrowserContext,
	target: MeasureTarget,
	options: MeasureOptions,
	errors: string[],
) {
	if (options.setupContext) {
		await options.setupContext(context);
	}
	const page = await context.newPage();
	page.on("pageerror", (error) => errors.push(error.message));
	page.on("requestfailed", (request) => {
		if (request.failure()?.errorText !== "net::ERR_ABORTED") {
			errors.push(`request_failed:${request.resourceType()}`);
		}
	});
	page.on("dialog", (dialog) => {
		void dialog.accept();
	});
	await throttle(page);
	const response = await page.goto(target.path, { waitUntil: "networkidle" });
	expect(response?.status(), target.name).toBe(target.status ?? 200);
	expect(new URL(page.url()).pathname.replace(/\/$/u, ""), target.name).toBe(
		new URL(target.path, options.origin).pathname.replace(/\/$/u, ""),
	);
	await expect(
		page.getByRole("heading", { name: target.heading, exact: true }).first(),
	).toBeVisible();
	expect(errors, target.name).toEqual([]);
	expect(
		await page.evaluate(() => ({
			vitals: typeof window.webVitals,
			binding: typeof window.reportPerformanceVital,
		})),
	).toEqual({ vitals: "object", binding: "function" });
	return page;
}
