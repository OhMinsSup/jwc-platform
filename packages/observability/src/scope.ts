import { AsyncLocalStorage } from "node:async_hooks";

/**
 * 요청(또는 큐 배치/크론 실행) 단위 관측 범위.
 * - requestId: 로그 상관관계 ID (Cloudflare cf-ray가 있으면 그 값, 없으면 생성). 큐 메시지에는 traceId로 실어 보낸다.
 * - distinctId: PostHog 사용자 ID (브라우저 PostHog 쿠키의 익명 ID, 관리자는 사용자 id). 없으면 null.
 * - captured: 응답 뒤에 한 번에 보낼 PostHog 이벤트 버퍼 (요청 지연을 늘리지 않는다).
 * - emitLog: 허용 목록을 통과한 구조화 로그를 OTLP 로그 수집기로 넘기는 훅.
 * - waitUntil: 응답 뒤에도 워커가 끝까지 기다릴 작업을 맡기는 곳 (Workers ctx.waitUntil). 범위를 만든 진입점이 채운다.
 */

export type ScopeLogLevel = "info" | "warn" | "error";

export interface ScopeLogRecord {
	attributes: Record<string, string | number | boolean>;
	body: string;
	level: ScopeLogLevel;
}

export interface CapturedEvent {
	event: string;
	properties: Record<string, unknown>;
	timestamp: string;
}

export interface TelemetryScope {
	captured: CapturedEvent[];
	distinctId: string | null;
	emitLog?: (record: ScopeLogRecord) => void;
	requestId: string;
	waitUntil?: (promise: Promise<unknown>) => void;
}

/** 한 범위가 메모리에 보관할 최대 이벤트 수 (폭주 시 메모리 부족 방지) */
const MAX_CAPTURED_EVENTS = 100;

const storage = new AsyncLocalStorage<TelemetryScope>();

export function createScope(
	requestId: string,
	distinctId: string | null = null,
): TelemetryScope {
	return { requestId, distinctId, captured: [] };
}

export function runInScope<T>(scope: TelemetryScope, run: () => T): T {
	return storage.run(scope, run);
}

/** 응답 뒤에 보낼 이벤트를 담는다. 버퍼가 가득 차서 버렸으면 false */
export function bufferEvent(
	scope: TelemetryScope,
	event: string,
	properties: Record<string, unknown>,
): boolean {
	if (scope.captured.length >= MAX_CAPTURED_EVENTS) {
		return false;
	}
	scope.captured.push({
		event,
		properties,
		timestamp: new Date().toISOString(),
	});
	return true;
}

interface ExceptionEvent {
	code: string;
	/** 앱이 잡아서 처리한 오류인지 */
	handled: boolean;
	level: ScopeLogLevel;
	/** 민감한 값을 지운 문장 */
	message: string;
	operation: string;
	/** 오류 추적에서 묶는 이름 */
	type: string;
}

/** PostHog 오류 추적 이벤트를 담는다. 버퍼가 가득 차서 버렸으면 false */
export function bufferException(
	scope: TelemetryScope,
	{ code, handled, level, message, operation, type }: ExceptionEvent,
): boolean {
	return bufferEvent(scope, "$exception", {
		$exception_list: [
			{ type, value: message, mechanism: { handled, synthetic: false } },
		],
		$exception_level: level,
		code,
		operation,
	});
}

/** 범위 밖(테스트, 모듈 초기화)이면 undefined */
export function currentScope(): TelemetryScope | undefined {
	return storage.getStore();
}

/**
 * 작업을 응답과 떼어 실행한다: 시작만 하고 기다리지 않으며, 워커 범위면 ctx.waitUntil로 끝까지 살려 둔다.
 * 결과·소요 시간이 응답에 드러나면 안 되는 일(예: 찾았을 때만 보내는 문자)에 쓴다.
 * 실패는 여기서 삼키므로 작업 안에서 직접 기록해야 한다.
 */
export function runAfterResponse(task: () => Promise<unknown>): void {
	const pending = task().catch(() => {
		// 실패 기록은 작업 쪽 책임이다: 응답 뒤 작업이 워커를 오류로 끝내지 않게 여기서 멈춘다
	});
	storage.getStore()?.waitUntil?.(pending);
}

/** 인증이 확인된 뒤 현재 요청의 익명 ID를 안정적인 사용자 ID로 바꾼다. */
export function identifyScope(distinctId: string): void {
	const scope = storage.getStore();
	if (scope) {
		scope.distinctId = distinctId;
	}
}

/** 현재 요청 ID (큐 메시지 traceId로 전파) */
export function currentRequestId(): string | undefined {
	return storage.getStore()?.requestId;
}
