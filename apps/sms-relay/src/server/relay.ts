import type { RelayReply, SendRequest } from "@jwc/sms/relay";
import type { SolapiClient } from "@jwc/solapi/client";

import { decideUpstream } from "../domain/upstream";
import type { Outcome } from "../domain/upstream";
import type { Logger } from "../platform/log";
import type { IdempotencyStore } from "./idempotency";
import { callUpstream } from "./upstream-call";

/**
 * 발송 유스케이스: 진행 중인 같은 요청 합치기 → 기억한 결과 확인 → Solapi 호출 → 판단 표 → 기억.
 * HTTP·서명은 http/, Solapi 인증은 @jwc/solapi, 판단은 domain/upstream이 맡는다.
 */

export interface RelayDeps {
	log: Logger;
	now: () => number;
	sender: string;
	solapi: SolapiClient;
	store: IdempotencyStore;
	timeoutMs?: number;
}

export interface SendContext {
	requestId?: string;
}

export interface Relay {
	send: (request: SendRequest, context?: SendContext) => Promise<RelayReply>;
}

interface Delivered {
	outcome: Outcome;
	reply: RelayReply;
}

/** 기억에 실패해도 발송은 이미 끝났으므로 성공 응답을 지킨다 (실패로 알리면 Worker가 다시 보낸다) */
async function remember(
	deps: RelayDeps,
	key: string,
	reply: RelayReply,
): Promise<void> {
	try {
		await deps.store.save(key, reply, deps.now());
	} catch (error) {
		deps.log("relay.error", {
			errorName: error instanceof Error ? error.name : "NonError",
		});
	}
}

export function createRelay(deps: RelayDeps): Relay {
	// 같은 키로 동시에 들어온 요청은 진행 중인 발송 하나를 함께 기다린다
	const inFlight = new Map<string, Promise<Delivered>>();

	async function sendOnce(request: SendRequest): Promise<Delivered> {
		const message = { to: request.to, from: deps.sender, text: request.text };
		const result = await callUpstream(deps.solapi, message, deps.timeoutMs);
		const decision = decideUpstream(result);
		if (decision.remember) {
			await remember(deps, request.idempotencyKey, decision.reply);
		}
		return { reply: decision.reply, outcome: decision.outcome };
	}

	async function recallOrSend(request: SendRequest): Promise<Delivered> {
		const remembered = await deps.store.lookup(
			request.idempotencyKey,
			deps.now(),
		);
		if (remembered) {
			return { reply: remembered, outcome: "replayed" };
		}
		return await sendOnce(request);
	}

	// 조회가 비동기라 진행 중 표시를 조회보다 먼저 건다 (그 사이에 같은 키가 끼어들지 않게)
	function deliver(request: SendRequest): Promise<Delivered> {
		const key = request.idempotencyKey;
		const pending = inFlight.get(key);
		if (pending) {
			return pending.then(({ reply }) => ({ reply, outcome: "replayed" }));
		}
		const started = recallOrSend(request).finally(() => inFlight.delete(key));
		inFlight.set(key, started);
		return started;
	}

	return {
		async send(request, context = {}) {
			const startedAt = deps.now();
			const { reply, outcome } = await deliver(request);
			deps.log("relay.send", {
				status: reply.status,
				outcome,
				durationMs: deps.now() - startedAt,
				...(context.requestId ? { requestId: context.requestId } : {}),
			});
			return reply;
		},
	};
}
