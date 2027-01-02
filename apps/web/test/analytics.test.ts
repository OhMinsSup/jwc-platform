import { describe, expect, it } from "vite-plus/test";

import { replayAllowedOn, sanitizeUrl } from "../src/platform/analytics/events";
import { routePattern } from "../src/platform/route-pattern";
import { isStaticAssetPath } from "../src/platform/server/telemetry/worker";

describe(sanitizeUrl, () => {
	it("완료 화면의 신청 열람 토큰도 분석 URL에서 지운다", () => {
		expect(
			sanitizeUrl(
				"https://x.test/f/retreat/done?id=private-token&updated=true#details",
			),
		).toBe("https://x.test/f/retreat/done");
	});

	it.each([
		"/admin/verify-phone?code=secret",
		"/api/auth/phone-number/verify?code=secret",
	])("인증 URL의 토큰을 분석 도구로 보내지 않는다: %s", (url) => {
		expect(sanitizeUrl(url)).toBe(url.split("?")[0]);
	});

	it("신청 내역 id(열람 권한)는 지운다", () => {
		expect(sanitizeUrl("https://x.test/r/AbC123_-xyz?ref=sms")).toBe(
			"https://x.test/r/:id?ref=sms",
		);
		expect(sanitizeUrl("/r/abc")).toBe("/r/:id");
	});

	it("다른 주소는 그대로 둔다", () => {
		expect(sanitizeUrl("https://x.test/f/retreat?step=review")).toBe(
			"https://x.test/f/retreat?step=review",
		);
	});
});

describe(replayAllowedOn, () => {
	it("공개 홈·폼 화면만 허용한다", () => {
		expect(replayAllowedOn("/")).toBe(true);
		expect(replayAllowedOn("/f/retreat")).toBe(true);
		expect(replayAllowedOn("/f/retreat/")).toBe(true);
	});

	it("관리자, 신청 내역, 완료 화면은 제외한다", () => {
		expect(replayAllowedOn("/admin/forms")).toBe(false);
		expect(replayAllowedOn("/r/abc")).toBe(false);
		expect(replayAllowedOn("/f/retreat/done")).toBe(false);
	});
});

describe("라우트·서버 경로 정규화", () => {
	it("열람 토큰·폼 ID·서버 함수 해시를 제거하고 정적 에셋을 구분한다", () => {
		expect(routePattern("/r/secret-id?ref=sms")).toBe("/r/:id");
		expect(routePattern("/f/retreat/done?id=token")).toBe("/f/:slug/done");
		expect(routePattern("/admin/forms/f123/submissions")).toBe(
			"/admin/forms/:id/submissions",
		);
		expect(routePattern("/_serverFn/abc123")).toBe("/_serverFn/:fn");
		expect(isStaticAssetPath("/assets/app.js")).toBe(true);
	});
});
