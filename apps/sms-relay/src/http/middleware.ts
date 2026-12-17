import {
	SIGNATURE_HEADER,
	TIMESTAMP_HEADER,
	verifySignedRequest,
} from "@jwc/common/signed-request";
import { REQUEST_ID_HEADER } from "@jwc/sms/relay";
import type { Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { defineMiddleware } from "hono/handler";

import type { Logger, RejectReason } from "../platform/log";
import type { RelayEnv } from "./env";

/** 문자 한 통 요청으로 충분한 크기. 읽는 도중에 넘으면 바로 끊고, 서명 확인(HMAC) 전에 거절한다 */
export const MAX_BODY_BYTES = 8 * 1024;

const REQUEST_ID_RE = /^[\w.-]{1,64}$/u;

export function rejection(
	log: Logger,
	reason: RejectReason,
	status: number,
	requestId: string | undefined,
): Response {
	log("relay.rejected", { reason, ...(requestId ? { requestId } : {}) });
	return Response.json({ error: reason }, { status });
}

/** 상관관계 id: 형식이 맞는 값만 받아 기록에 싣는다 (아무 문자열이나 로그에 넣지 않는다) */
export const requestIdMiddleware = defineMiddleware<RelayEnv>((c, next) => {
	const raw = c.req.header(REQUEST_ID_HEADER) ?? "";
	c.set("requestId", REQUEST_ID_RE.test(raw) ? raw : undefined);
	return next();
});

export function sizeLimit(log: Logger) {
	return bodyLimit({
		maxSize: MAX_BODY_BYTES,
		onError: (c) => {
			const requestId: unknown = c.get("requestId");
			return rejection(
				log,
				"too_large",
				413,
				typeof requestId === "string" ? requestId : undefined,
			);
		},
	});
}

export interface SignatureDeps {
	key: CryptoKey;
	log: Logger;
	now: () => number;
}

/** 본문을 읽어 서명을 확인한다. 통과하면 원문, 아니면 401 응답 */
export async function readSignedBody(
	c: Context<RelayEnv>,
	deps: SignatureDeps,
): Promise<string | Response> {
	const body = await c.req.text();
	const verified = await verifySignedRequest(
		deps.key,
		{
			body,
			signature: c.req.header(SIGNATURE_HEADER) ?? "",
			timestamp: c.req.header(TIMESTAMP_HEADER) ?? "",
		},
		deps.now(),
	);
	return verified
		? body
		: rejection(deps.log, "unauthorized", 401, c.get("requestId"));
}
