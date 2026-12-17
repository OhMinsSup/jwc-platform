import { messageIdOf } from "@jwc/solapi/client";
import type { SolapiClient } from "@jwc/solapi/client";

import type { IdempotencyStore } from "./idempotency";
import type { RelayReply, SendRequest } from "./send-request";

/**
 * 중계의 핵심: 같은 요청 걸러 내기 → Solapi 호출 → 결과 정리.
 * HTTP·서명은 app.ts가, 실제 Solapi 인증은 @jwc/solapi가 맡는다.
 */

type Outcome = "sent" | "replayed" | "failed";

export interface RelayLogEntry {
	durationMs: number;
	event: "sms.relay";
	outcome: Outcome;
	status: number;
}

export interface RelayDeps {
	log: (entry: RelayLogEntry) => void;
	now: () => number;
	sender: string;
	solapi: SolapiClient;
	store: IdempotencyStore;
}

export interface Relay {
	send: (request: SendRequest) => Promise<RelayReply>;
}

/** 다시 보내면 결과가 달라질 수 있는 실패: 기억하지 않는다 */
function isRetryable(status: number): boolean {
	return status === 429 || status >= 500;
}

async function callSolapi(
	deps: RelayDeps,
	request: SendRequest,
): Promise<RelayReply> {
	let response: Response;
	try {
		response = await deps.solapi.send({
			to: request.to,
			from: deps.sender,
			text: request.text,
		});
	} catch {
		return { status: 502, body: { error: "upstream_unreachable" } };
	}
	if (!response.ok) {
		return {
			status: response.status,
			body: { error: "upstream", upstreamStatus: response.status },
		};
	}
	const json: unknown = await response.json().catch(() => null);
	return { status: 200, body: { messageId: messageIdOf(json) } };
}

export function createRelay(deps: RelayDeps): Relay {
	// 같은 키로 동시에 들어온 요청은 진행 중인 발송 하나를 함께 기다린다
	const inFlight = new Map<string, Promise<RelayReply>>();

	async function sendOnce(request: SendRequest, key: string | undefined) {
		const reply = await callSolapi(deps, request);
		if (key && !isRetryable(reply.status)) {
			deps.store.save(key, reply, deps.now());
		}
		return reply;
	}

	async function deliver(
		request: SendRequest,
	): Promise<{ reply: RelayReply; outcome: Outcome }> {
		const key = request.idempotencyKey;
		const remembered = key ? deps.store.lookup(key, deps.now()) : null;
		if (remembered) {
			return { reply: remembered, outcome: "replayed" };
		}
		const pending = key ? inFlight.get(key) : undefined;
		if (pending) {
			return { reply: await pending, outcome: "replayed" };
		}
		const started = sendOnce(request, key);
		if (key) {
			inFlight.set(key, started);
		}
		try {
			const reply = await started;
			return { reply, outcome: reply.status === 200 ? "sent" : "failed" };
		} finally {
			if (key) {
				inFlight.delete(key);
			}
		}
	}

	return {
		async send(request) {
			const startedAt = deps.now();
			const { reply, outcome } = await deliver(request);
			deps.log({
				event: "sms.relay",
				status: reply.status,
				outcome,
				durationMs: deps.now() - startedAt,
			});
			return reply;
		},
	};
}
