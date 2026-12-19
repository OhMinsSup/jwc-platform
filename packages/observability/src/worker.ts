import { bindScopeLogs, flushPostHogLogs } from "./otlp-logs";
import type { ScopeLogEmitter } from "./otlp-logs";
import { distinctIdFromCookie, flushToPostHog } from "./posthog";
import type { FlushResult, PostHogConfig } from "./posthog";
import { createScope, runInScope } from "./scope";
import type { ScopeLogLevel, TelemetryScope } from "./scope";

/**
 * 워커 진입점(fetch/queue/scheduled)을 관측 범위로 감싼다.
 * 범위 안의 모든 카탈로그 로그와 HTTP·작업 지연 지표가 OTLP Logs와 PostHog batch 이벤트로 전송된다.
 */

export interface WaitUntilContext {
	waitUntil: (promise: Promise<unknown>) => void;
}

export type WorkerFetch<Env, Ctx extends WaitUntilContext> = (
	request: Request,
	env: Env,
	ctx: Ctx,
) => Promise<Response>;

export interface ObserveOptions {
	/** 정적 에셋 등 정상 2xx 분석 이벤트에서 제외할 경로 판별 */
	isStaticPath?: (pathname: string) => boolean;
	/** 전송 실패 보고 (범위 밖에서 호출된다: 실패 로그가 다시 버퍼에 쌓이지 않게) */
	onFlushFailed?: (result: FlushResult) => void;
	/** 요청마다 읽는 PostHog 설정 (없으면 보내지 않는다) */
	posthog: () => PostHogConfig | null;
	/** 개인정보·토큰을 제거한 정규화 경로 (예: /r/:id) */
	sanitizePath?: (pathname: string) => string;
	/** OTLP 로그 리소스 service.name (기본값: "worker") */
	serviceName?: string;
}

const DEFAULT_SERVICE_NAME = "worker";
const REQUEST_ID_HEADER = "x-request-id";
const MAX_SCOPE_EVENTS = 100;

function requestIdOf(request: Request): string {
	return request.headers.get("cf-ray") ?? crypto.randomUUID();
}

function elapsedMs(startedAt: number): number {
	return Math.max(0, Math.round(performance.now() - startedAt));
}

function statusLevelOf(status: number): ScopeLogLevel {
	if (status >= 500) {
		return "error";
	}
	return status >= 400 ? "warn" : "info";
}

function pathnameOf(request: Request): string {
	try {
		return new URL(request.url).pathname;
	} catch {
		return "/";
	}
}

async function flush(
	scope: TelemetryScope,
	config: PostHogConfig | null,
	options: ObserveOptions,
): Promise<void> {
	const result = await flushToPostHog(scope, config);
	if (result.status !== undefined || result.error !== undefined) {
		options.onFlushFailed?.(result);
	}
}

function pushScopeEvent(
	scope: TelemetryScope,
	event: string,
	properties: Record<string, unknown>,
): void {
	if (scope.captured.length < MAX_SCOPE_EVENTS) {
		scope.captured.push({
			event,
			properties,
			timestamp: new Date().toISOString(),
		});
	}
}

const SAFE_ERROR_NAMES = new Set([
	"AbortError",
	"DOMException",
	"Error",
	"RangeError",
	"SyntaxError",
	"TimeoutError",
	"TypeError",
]);

function safeErrorType(error: unknown): string {
	return error instanceof Error && SAFE_ERROR_NAMES.has(error.name)
		? error.name
		: "Error";
}

function pushUnhandledException(
	scope: TelemetryScope,
	operation: string,
	error: unknown,
): string {
	const type = safeErrorType(error);
	const message = `${type}:${operation}`;
	pushScopeEvent(scope, "$exception", {
		$exception_list: [
			{
				type,
				value: message,
				mechanism: { handled: false, synthetic: false },
			},
		],
		$exception_level: "error",
		code: "unhandled",
		operation,
	});
	return message;
}

function scheduleFlush(
	ctx: WaitUntilContext,
	scope: TelemetryScope,
	config: PostHogConfig | null,
	serviceName: string,
	options: ObserveOptions,
): void {
	ctx.waitUntil(flush(scope, config, options));
	if (config) {
		ctx.waitUntil(flushPostHogLogs(config, serviceName));
	}
}

function recordFetchOutcome(args: {
	durationMs: number;
	emit: ScopeLogEmitter;
	isStatic: boolean;
	method: string;
	route: string;
	scope: TelemetryScope;
	status: number;
}): void {
	const statusClass = `${Math.floor(args.status / 100)}xx`;
	args.emit(statusLevelOf(args.status), "worker.fetch_responded", {
		"http.method": args.method,
		"http.route": args.route,
		"http.status_code": args.status,
		duration_ms: args.durationMs,
	});
	if (!args.isStatic || args.status >= 400) {
		pushScopeEvent(args.scope, "server_request", {
			method: args.method,
			route: args.route,
			status: args.status,
			statusClass,
			durationMs: args.durationMs,
		});
	}
}

function withRequestIdHeader(response: Response, requestId: string): Response {
	const headers = new Headers(response.headers);
	headers.set(REQUEST_ID_HEADER, requestId);
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}

function recordFetchFailure(args: {
	durationMs: number;
	emit: ScopeLogEmitter;
	error: unknown;
	method: string;
	route: string;
	scope: TelemetryScope;
}): void {
	const message = pushUnhandledException(
		args.scope,
		`fetch:${args.route}`,
		args.error,
	);
	args.emit("error", "worker.fetch_failed", {
		"http.method": args.method,
		"http.route": args.route,
		duration_ms: args.durationMs,
		error: message,
	});
	pushScopeEvent(args.scope, "server_request", {
		method: args.method,
		route: args.route,
		status: 500,
		statusClass: "5xx",
		durationMs: args.durationMs,
	});
}

async function runObservedFetch<Env, Ctx extends WaitUntilContext>(
	inner: WorkerFetch<Env, Ctx>,
	options: ObserveOptions,
	serviceName: string,
	args: { ctx: Ctx; env: Env; request: Request },
): Promise<Response> {
	const { ctx, env, request } = args;
	const config = options.posthog();
	const distinctId = config
		? distinctIdFromCookie(request.headers.get("cookie"), config.apiKey)
		: null;
	const scope = createScope(requestIdOf(request), distinctId);
	scope.waitUntil = (promise) => ctx.waitUntil(promise);
	const emit = bindScopeLogs(scope, config, serviceName);
	const rawPath = pathnameOf(request);
	const route = options.sanitizePath ? options.sanitizePath(rawPath) : rawPath;
	const isStatic = options.isStaticPath?.(rawPath) ?? false;
	const startedAt = performance.now();
	emit("info", "worker.fetch_received", {
		"http.method": request.method,
		"http.route": route,
	});
	try {
		const response = await runInScope(scope, () => inner(request, env, ctx));
		recordFetchOutcome({
			durationMs: elapsedMs(startedAt),
			emit,
			isStatic,
			method: request.method,
			route,
			scope,
			status: response.status,
		});
		return withRequestIdHeader(response, scope.requestId);
	} catch (error) {
		recordFetchFailure({
			durationMs: elapsedMs(startedAt),
			emit,
			error,
			method: request.method,
			route,
			scope,
		});
		throw error;
	} finally {
		scheduleFlush(ctx, scope, config, serviceName, options);
	}
}

/** 요청 1개 = 범위 1개. 응답에 x-request-id를 붙이고 HTTP 지연·상태 지표와 OTLP 로그를 전송한다 */
export function observeFetch<Env, Ctx extends WaitUntilContext>(
	inner: WorkerFetch<Env, Ctx>,
	options: ObserveOptions,
): WorkerFetch<Env, Ctx> {
	const serviceName = options.serviceName ?? DEFAULT_SERVICE_NAME;
	return (request, env, ctx) =>
		runObservedFetch(inner, options, serviceName, { ctx, env, request });
}

/** 큐 배치/크론 실행 1회 = 범위 1개. 작업 소요 시간·성공 여부와 내부 카탈로그 로그를 함께 전송한다 */
export async function observeTask<T>(
	label: string,
	ctx: WaitUntilContext,
	run: () => Promise<T>,
	options: ObserveOptions,
): Promise<T> {
	const serviceName = options.serviceName ?? DEFAULT_SERVICE_NAME;
	const config = options.posthog();
	const scope = createScope(`${label}:${crypto.randomUUID()}`);
	scope.waitUntil = (promise) => ctx.waitUntil(promise);
	const emit = bindScopeLogs(scope, config, serviceName);
	const startedAt = performance.now();
	emit("info", "worker.task_started", { task: label });
	try {
		const result = await runInScope(scope, run);
		const durationMs = elapsedMs(startedAt);
		emit("info", "worker.task_completed", {
			task: label,
			ok: true,
			duration_ms: durationMs,
		});
		pushScopeEvent(scope, "worker_task_completed", {
			task: label,
			ok: true,
			durationMs,
		});
		return result;
	} catch (error) {
		const durationMs = elapsedMs(startedAt);
		const message = pushUnhandledException(scope, `task:${label}`, error);
		emit("error", "worker.task_failed", {
			task: label,
			ok: false,
			duration_ms: durationMs,
			error: message,
		});
		pushScopeEvent(scope, "worker_task_completed", {
			task: label,
			ok: false,
			durationMs,
		});
		throw error;
	} finally {
		scheduleFlush(ctx, scope, config, serviceName, options);
	}
}
