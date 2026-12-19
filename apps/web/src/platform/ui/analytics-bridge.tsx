import type { AnalyticsConfig } from "@jwc/analytics";
import { observeNavigationTiming } from "@jwc/analytics/performance";
import { useLocation, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

import { initAnalytics, syncReplay, track } from "../analytics/client";
import { sanitizeRoute } from "../analytics/events";

function useNavigationTelemetry(
	config: AnalyticsConfig | null,
	initialPathname: string,
) {
	const initialRouteRef = useRef(sanitizeRoute(initialPathname));
	// 초기 페이지 로드 완료 시점에 Navigation Timing(TTFB·DCL·Load)을 한 번 기록한다.
	useEffect(() => {
		const stop = config
			? observeNavigationTiming(initialRouteRef.current, (metrics) => {
					track("web_navigation_timing", metrics);
				})
			: null;
		return () => {
			stop?.();
		};
	}, [config]);
}

function useRouteTransitionTelemetry(config: AnalyticsConfig | null) {
	const router = useRouter();
	// TanStack Router 전환 시작/완료 이벤트 구독으로 SPA 라우트 전환 소요 시간을 계측한다.
	useEffect(() => {
		let pending: { fromRoute: string; startedAt: number } | null = null;
		const unsubBefore = config
			? router.subscribe("onBeforeLoad", (event) => {
					if (event.pathChanged) {
						pending = {
							fromRoute: sanitizeRoute(event.fromLocation?.pathname ?? "/"),
							startedAt: performance.now(),
						};
					}
				})
			: null;
		const unsubResolved = config
			? router.subscribe("onResolved", (event) => {
					if (!pending) {
						return;
					}
					track("web_route_transition", {
						fromRoute: pending.fromRoute,
						toRoute: sanitizeRoute(event.toLocation.pathname),
						durationMs: Math.max(
							0,
							Math.round(performance.now() - pending.startedAt),
						),
					});
					pending = null;
				})
			: null;
		return () => {
			unsubBefore?.();
			unsubResolved?.();
		};
	}, [config, router]);
}

/**
 * 분석 초기화 + 경로별 세션 리플레이 동기화 + 초기 로드·SPA 라우트 전환 성능 지표 계측.
 * 화면에는 아무것도 그리지 않는다.
 */
export function AnalyticsBridge({
	config,
}: {
	config: AnalyticsConfig | null;
}) {
	const pathname = useLocation({ select: (location) => location.pathname });

	useEffect(() => {
		initAnalytics(config);
	}, [config]);

	useEffect(() => {
		syncReplay(pathname);
	}, [pathname]);

	useNavigationTelemetry(config, pathname);
	useRouteTransitionTelemetry(config);

	return null;
}
