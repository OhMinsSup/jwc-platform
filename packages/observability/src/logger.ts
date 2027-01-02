import { scrubText } from "@jwc/common/allow-list";

import { allowedFields } from "./catalog";
import type { EventCatalog, EventFields, FieldValue } from "./catalog";
import { bufferEvent, bufferException, currentScope } from "./scope";
import type { ScopeLogLevel } from "./scope";

/**
 * 카탈로그 기반 구조화 로거. 요청 범위 안이면 requestId를 붙이고,
 * 허용 목록을 통과한 로그를 OTLP 로그 수집기와 PostHog 이벤트 버퍼에 함께 적재한다.
 */

export type LogLevel = ScopeLogLevel;

/** 오류 추적에 보낼 수 있는 분류된 실패 (앱의 오류 카탈로그 결과를 이 모양으로 넘긴다) */
export interface ReportableFailure {
	code: string;
	/** 내부 문장 (사용자 문장 아님). 보내기 전에 정리한다 */
	internalMessage: string;
	level: LogLevel;
	/** false면 보고하지 않는다 (입력 오류처럼 정상 흐름) */
	report: boolean;
}

type Emit<C extends EventCatalog> = <E extends keyof C & string>(
	event: E,
	fields?: EventFields<C, E>,
) => void;

export interface Logger<C extends EventCatalog> {
	captureException: (failure: ReportableFailure, operation: string) => void;
	error: Emit<C>;
	info: Emit<C>;
	warn: Emit<C>;
}

const CONSOLE: Record<LogLevel, (line: string) => void> = {
	info: (line) => {
		console.log(line);
	},
	warn: (line) => {
		console.warn(line);
	},
	error: (line) => {
		console.error(line);
	},
};

function toLogAttributes(
	requestId: string,
	fields: Record<string, FieldValue>,
): Record<string, string | number | boolean> {
	const attributes: Record<string, string | number | boolean> = {
		"request.id": requestId,
	};
	for (const [key, value] of Object.entries(fields)) {
		if (value !== null) {
			attributes[key] = value;
		}
	}
	return attributes;
}

/** 보고 대상 실패를 현재 범위의 PostHog 버퍼($exception)와 OTLP 로그로 보낸다 (범위 밖이면 무시) */
function captureException(failure: ReportableFailure, operation: string): void {
	const scope = currentScope();
	if (!(scope && failure.report)) {
		return;
	}
	const message = scrubText(failure.internalMessage);
	const buffered = bufferException(scope, {
		type: failure.code,
		code: failure.code,
		handled: true,
		level: failure.level,
		message,
		operation,
	});
	if (!buffered) {
		return;
	}
	scope.emitLog?.({
		level: failure.level,
		body: "exception.captured",
		attributes: {
			"request.id": scope.requestId,
			code: failure.code,
			operation,
			message,
		},
	});
}

export function createLogger<C extends EventCatalog>(catalog: C): Logger<C> {
	function write<E extends keyof C & string>(
		level: LogLevel,
		event: E,
		fields: EventFields<C, E> = {},
	): void {
		const scope = currentScope();
		const safe = allowedFields(catalog, event, fields);
		CONSOLE[level](
			JSON.stringify({
				level,
				event,
				at: new Date().toISOString(),
				requestId: scope?.requestId,
				...safe,
			}),
		);
		if (scope) {
			scope.emitLog?.({
				level,
				body: event,
				attributes: toLogAttributes(scope.requestId, safe),
			});
			if (catalog[event]?.analytics === true) {
				bufferEvent(scope, event.replaceAll(".", "_"), safe);
			}
		}
	}

	return {
		info: (event, fields) => {
			write("info", event, fields);
		},
		warn: (event, fields) => {
			write("warn", event, fields);
		},
		error: (event, fields) => {
			write("error", event, fields);
		},
		captureException,
	};
}
