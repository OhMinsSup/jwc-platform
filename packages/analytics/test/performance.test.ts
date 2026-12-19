import { describe, expect, it } from "vite-plus/test";

import {
	extractNavigationTiming,
	PERFORMANCE_CAPTURE,
	sanitizePerformanceProperties,
} from "../src/performance";

describe("성능 지표 개인정보 경계", () => {
	it("Web Vitals에 LCP·INP·CLS·FCP를 모두 포함하고 DOM attribution은 끈다", () => {
		expect(PERFORMANCE_CAPTURE.web_vitals).toBe(true);
		expect(PERFORMANCE_CAPTURE.web_vitals_allowed_metrics).toStrictEqual([
			"LCP",
			"INP",
			"CLS",
			"FCP",
		]);
		expect(PERFORMANCE_CAPTURE.web_vitals_attribution).toBe(false);
	});

	it("Navigation Timing에서 개인정보 없는 숫자 지표만 추출한다", () => {
		expect(
			extractNavigationTiming(
				{
					domContentLoadedEventEnd: 420.4,
					loadEventEnd: 815.6,
					requestStart: 20,
					responseStart: 135.2,
					startTime: 0,
					transferSize: 18_432,
					type: "navigate",
				},
				"/f/:slug",
			),
		).toStrictEqual({
			route: "/f/:slug",
			ttfbMs: 115,
			domContentLoadedMs: 420,
			loadMs: 816,
			transferBytes: 18_432,
			navigationType: "navigate",
		});
	});

	it("숫자 지표만 남기고 중첩 URL·DOM·상세 원본을 버린다", () => {
		const properties: Record<string, unknown> = {
			$web_vitals_LCP_value: 1200,
			$web_vitals_INP_value: 48,
			$web_vitals_CLS_value: 0.01,
			$web_vitals_LCP_event: {
				navigationURL: "https://x.test/r/private-id",
				attribution: { target: "#personal-name" },
			},
			$web_vitals_INP_event: {
				$current_url: "https://x.test/f/a/done?id=private-id",
				entries: [{ target: "personal-value" }],
			},
		};
		sanitizePerformanceProperties(properties);
		expect(properties).toStrictEqual({
			$web_vitals_LCP_value: 1200,
			$web_vitals_INP_value: 48,
			$web_vitals_CLS_value: 0.01,
		});
	});

	it("일반 제품 이벤트의 허용된 속성은 유지한다", () => {
		const properties = { formSlug: "retreat", stepCount: 3 };
		sanitizePerformanceProperties(properties);
		expect(properties).toStrictEqual({ formSlug: "retreat", stepCount: 3 });
	});
});
