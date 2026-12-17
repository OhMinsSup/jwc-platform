import type { RelayReply } from "./send-request";

/**
 * Solapi 호출 결과를 중계 응답으로 바꾸는 판단 표 (순수 함수).
 * - 상태 코드는 Worker가 재시도를 판단하도록 그대로 넘긴다 (429·5xx·502·504 = 재시도).
 * - 다시 보내면 결과가 달라질 수 있는 실패는 기억하지 않는다. 그래야 재시도가 실제로 다시 보낸다.
 */

export type UpstreamResult =
	| { kind: "response"; messageId: string; status: number }
	| { kind: "timeout" }
	| { kind: "unreachable" };

export type Outcome = "failed" | "replayed" | "sent";

export interface UpstreamDecision {
	outcome: Exclude<Outcome, "replayed">;
	remember: boolean;
	reply: RelayReply;
}

const NETWORK_FAILURES = {
	timeout: { status: 504, body: { error: "upstream_timeout" } },
	unreachable: { status: 502, body: { error: "upstream_unreachable" } },
} as const satisfies Record<string, RelayReply>;

function isRetryableStatus(status: number): boolean {
	return status === 429 || status >= 500;
}

export function decideUpstream(result: UpstreamResult): UpstreamDecision {
	if (result.kind !== "response") {
		return {
			reply: NETWORK_FAILURES[result.kind],
			remember: false,
			outcome: "failed",
		};
	}
	if (result.status >= 200 && result.status < 300) {
		return {
			reply: { status: 200, body: { messageId: result.messageId } },
			remember: true,
			outcome: "sent",
		};
	}
	return {
		reply: {
			status: result.status,
			body: { error: "upstream", upstreamStatus: result.status },
		},
		remember: !isRetryableStatus(result.status),
		outcome: "failed",
	};
}
