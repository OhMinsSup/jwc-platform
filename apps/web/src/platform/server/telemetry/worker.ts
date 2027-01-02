import {
	observeFetch as observeFetchWith,
	observeTask as observeTaskWith,
} from "@jwc/observability/worker";
import type {
	ObserveOptions,
	WorkerFetch as GenericWorkerFetch,
} from "@jwc/observability/worker";
import { waitUntil } from "void";
import type { CloudEnv } from "void";

import { routePattern } from "../../route-pattern";
import { log } from "../log";
import { posthogConfig } from "../runtime";

/** 앱 워커 시그니처 (void 바인딩 + Workers 실행 컨텍스트) */
export type WorkerFetch = GenericWorkerFetch<
	CloudEnv["Bindings"],
	ExecutionContext
>;

const STATIC_EXT = /\.(?:css|ico|js|map|png|svg|webmanifest|woff2?)$/u;

export function isStaticAssetPath(pathname: string): boolean {
	return (
		pathname.startsWith("/assets/") ||
		pathname.startsWith("/_build/") ||
		STATIC_EXT.test(pathname)
	);
}

const OPTIONS: ObserveOptions = {
	serviceName: "jwc-form-worker",
	isStaticPath: isStaticAssetPath,
	sanitizePath: routePattern,
	posthog: () => {
		const config = posthogConfig();
		return config ? { ...config, serverDistinctId: "jwc-form-server" } : null;
	},
	onFlushFailed: (result) => {
		log.warn("telemetry.flush_failed", {
			status: result.status ?? null,
			error: result.error ?? null,
		});
	},
};

/** 요청 1개 = 관측 범위 1개 (requestId, 응답 뒤 PostHog 전송) */
export function observeFetch(inner: WorkerFetch): WorkerFetch {
	return observeFetchWith(inner, OPTIONS);
}

/**
 * 큐 배치/크론 실행 1회 = 관측 범위 1개. crons/·queues/ 핸들러가 자기 안에서 직접 감싼다.
 * 운영 빌드의 void 래퍼는 server.ts를 거치지 않고 핸들러를 부르고, 큐에는 ctx도 넘기지 않는다 (ADR-0002).
 * 그래서 진입점 ctx 대신 void의 waitUntil로 전송을 끝까지 맡긴다.
 */
export function observeTask<T>(
	label: string,
	run: () => Promise<T>,
): Promise<T> {
	return observeTaskWith(label, { waitUntil }, run, OPTIONS);
}
