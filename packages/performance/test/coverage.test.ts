import { readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vite-plus/test";

import { PERFORMANCE_FORM } from "../e2e/fixture";
import { performancePages } from "../e2e/pages";
import { WEB_APP_DIR } from "../e2e/settings";

describe("전 페이지 성능 검사 범위", () => {
	it("화면 라우트가 추가되면 성능 시나리오 누락을 알린다", () => {
		const files = readdirSync(path.join(WEB_APP_DIR, "src/routes"), {
			recursive: true,
		});
		const routes = files
			.filter((file): file is string => typeof file === "string")
			.filter(
				(file) =>
					file.endsWith(".tsx") &&
					!file.endsWith("route.tsx") &&
					!file.startsWith("__"),
			)
			.map(
				(file) =>
					`/${file.replaceAll("_console/", "").replaceAll(/(?:^|\/)index\.tsx$|\.tsx$/gu, "")}`.replace(
						/\/$/u,
						"",
					) || "/",
			);
		const pages = performancePages("/r/fixture");
		const covered = pages
			.filter((page) => page.status !== 404)
			.map(({ path: pagePath }) =>
				pagePath
					.split("?")[0]
					?.replace(`/f/${PERFORMANCE_FORM.slug}`, "/f/$slug")
					.replace(
						`/admin/forms/${PERFORMANCE_FORM.id}`,
						"/admin/forms/$formId",
					)
					.replace("/r/fixture", "/r/$id"),
			);
		expect(new Set(covered)).toStrictEqual(new Set(routes));
		expect(new Set(pages.map(({ name }) => name)).size).toBe(pages.length);
	});
});
