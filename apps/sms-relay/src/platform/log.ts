import type { Outcome } from "../domain/upstream";

/**
 * 로그 이벤트 카탈로그: 이벤트마다 남길 수 있는 필드를 타입으로 먼저 정한다.
 * 번호·문자 내용·idempotencyKey·비밀값은 어떤 이벤트에도 넣을 자리가 없다.
 * 출력은 한 줄 JSON (컨테이너 로그 → docker logs / 수집기).
 */

export type RejectReason = "invalid_request" | "too_large" | "unauthorized";

export interface LogEvents {
	"relay.error": { errorName: string; requestId?: string };
	"relay.rejected": { reason: RejectReason; requestId?: string };
	"relay.send": {
		durationMs: number;
		outcome: Outcome;
		requestId?: string;
		status: number;
	};
	"relay.started": { port: number };
	"relay.stopped": { drained: boolean };
	"relay.stopping": { signal: string };
}

export type Logger = <E extends keyof LogEvents>(
	event: E,
	fields: LogEvents[E],
) => void;

export function createJsonLogger(
	write: (line: string) => void = (line) => {
		console.log(line);
	},
	now: () => number = Date.now,
): Logger {
	return (event, fields) => {
		write(
			JSON.stringify({ time: new Date(now()).toISOString(), event, ...fields }),
		);
	};
}
