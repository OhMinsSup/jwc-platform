// @vitest-environment jsdom
import { readdirSync } from "node:fs";
import path from "node:path";

import {
	createMemoryHistory,
	createRootRoute,
	createRouter,
	RouterProvider,
} from "@tanstack/react-router";
import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vite-plus/test";

import type { Widget } from "../src/features/widgets/catalog";
import { WIDGETS } from "../src/features/widgets/catalog";
import { WidgetList } from "../src/features/widgets/ui/widget-list";

const LAB_ROUTES = path.join(import.meta.dirname, "../src/routes/lab");
/** 목록 화면과 공통 틀은 위젯이 아니다 */
const FRAME_FILES = new Set(["index.tsx", "route.tsx"]);

async function renderList(widgets: readonly Widget[]): Promise<Document> {
	const router = createRouter({
		history: createMemoryHistory({ initialEntries: ["/"] }),
		routeTree: createRootRoute({
			component: () => createElement(WidgetList, { widgets }),
		}),
	});
	await router.load();
	const html = renderToString(createElement(RouterProvider, { router }));
	return new DOMParser().parseFromString(html, "text/html");
}

describe("위젯 표", () => {
	it("routes/lab의 위젯 화면과 표가 일치한다", () => {
		const routes = readdirSync(LAB_ROUTES)
			.filter((file) => file.endsWith(".tsx") && !FRAME_FILES.has(file))
			.map((file) => `/lab/${path.basename(file, ".tsx")}`);
		expect(WIDGETS.map(({ to }) => to).toSorted()).toStrictEqual(
			routes.toSorted(),
		);
	});
});

describe(WidgetList, () => {
	it("위젯이 없으면 빈 상태를 보여 준다", async () => {
		const page = await renderList([]);
		expect(page.body.textContent).toContain("아직 위젯이 없습니다");
		expect(page.querySelectorAll("a")).toHaveLength(0);
	});

	it("위젯마다 이름·설명과 화면 링크를 보여 준다", async () => {
		const page = await renderList([
			{ name: "예시", description: "예시 설명", to: "/lab" },
		]);
		const link = page.querySelector("a");
		expect(link?.textContent).toBe("예시");
		expect(link?.getAttribute("href")).toBe("/lab");
		expect(page.body.textContent).toContain("예시 설명");
	});
});
