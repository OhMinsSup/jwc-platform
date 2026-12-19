import type { PostHogConfig } from "posthog-js";

/** 실제 사용자 지표만 수집한다. DOM·입력 요소 attribution과 실험적 soft navigation은 사용하지 않는다. */
export const PERFORMANCE_CAPTURE = {
	web_vitals: true,
	web_vitals_allowed_metrics: ["LCP", "INP", "CLS", "FCP"],
	web_vitals_attribution: false,
} satisfies Exclude<PostHogConfig["capture_performance"], boolean | undefined>;

export interface NavigationTimingMetrics {
	domContentLoadedMs: number;
	loadMs: number;
	navigationType: string;
	route: string;
	transferBytes: number;
	ttfbMs: number;
}

/** 숫자 *_value만 필요하다. SDK의 상세 이벤트에는 중첩 URL·DOM·원본 entries가 들어갈 수 있다. */
export function sanitizePerformanceProperties(
	properties: Record<string, unknown>,
): void {
	delete properties.$web_vitals_LCP_event;
	delete properties.$web_vitals_INP_event;
	delete properties.$web_vitals_CLS_event;
	delete properties.$web_vitals_FCP_event;
}

function roundMs(value: number): number {
	return Number.isFinite(value) && value >= 0 ? Math.round(value) : 0;
}

export interface NavigationTimingLike {
	domContentLoadedEventEnd: number;
	loadEventEnd: number;
	requestStart: number;
	responseStart: number;
	startTime: number;
	transferSize: number;
	type: string;
}

function isNavigationEntry(
	entry: PerformanceEntry | undefined,
): entry is PerformanceNavigationTiming {
	return (
		entry !== undefined &&
		"responseStart" in entry &&
		"domContentLoadedEventEnd" in entry &&
		"loadEventEnd" in entry &&
		"transferSize" in entry &&
		"type" in entry
	);
}

/** Navigation Timing 엔트리에서 개인정보 없는 핵심 초기 로드 숫자 지표만 추출한다 */
export function extractNavigationTiming(
	entry: NavigationTimingLike,
	route: string,
): NavigationTimingMetrics {
	return {
		route,
		ttfbMs: roundMs(entry.responseStart - entry.requestStart),
		domContentLoadedMs: roundMs(
			entry.domContentLoadedEventEnd - entry.startTime,
		),
		loadMs: roundMs(entry.loadEventEnd - entry.startTime),
		transferBytes: roundMs(entry.transferSize),
		navigationType: entry.type,
	};
}

/** 브라우저 PerformanceNavigationTiming에서 개인정보 없는 핵심 초기 로드 숫자 지표만 추출한다 */
export function readNavigationTiming(
	route: string,
): NavigationTimingMetrics | null {
	if (
		typeof performance === "undefined" ||
		typeof performance.getEntriesByType !== "function"
	) {
		return null;
	}
	const [entry] = performance.getEntriesByType("navigation");
	if (!isNavigationEntry(entry)) {
		return null;
	}
	return extractNavigationTiming(entry, route);
}

/** 페이지 load 완료 시점에 초기 로드 성능 지표를 한 번 읽어 콜백으로 넘긴다 */
export function observeNavigationTiming(
	route: string,
	onMeasured: (metrics: NavigationTimingMetrics) => void,
): () => void {
	let timer: ReturnType<typeof setTimeout> | null = null;
	const emit = () => {
		timer = setTimeout(() => {
			timer = null;
			const metrics = readNavigationTiming(route);
			if (metrics) {
				onMeasured(metrics);
			}
		}, 0);
	};
	const listening =
		typeof window !== "undefined" &&
		typeof document !== "undefined" &&
		document.readyState !== "complete";
	if (typeof window !== "undefined" && typeof document !== "undefined") {
		if (listening) {
			window.addEventListener("load", emit, { once: true });
		} else {
			emit();
		}
	}
	return () => {
		if (listening) {
			window.removeEventListener("load", emit);
		}
		if (timer !== null) {
			clearTimeout(timer);
		}
	};
}
