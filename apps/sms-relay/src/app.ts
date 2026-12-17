import {
	SIGNATURE_HEADER,
	TIMESTAMP_HEADER,
	verifySignedRequest,
} from "@jwc/common/signed-request";
import { Hono } from "hono";

import type { Relay } from "./relay";
import { SendRequestSchema } from "./send-request";

/** 문자 한 통 요청으로 충분한 크기. 큰 본문은 서명 확인(HMAC) 전에 거절한다 */
export const MAX_BODY_BYTES = 8 * 1024;

export interface AppDeps {
	key: CryptoKey;
	now: () => number;
	relay: Pick<Relay, "send">;
}

function jsonReply(body: unknown, status: number): Response {
	return Response.json(body, { status });
}

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

export function createApp(deps: AppDeps): Hono {
	const app = new Hono();

	app.get("/health", (c) => c.json({ ok: true }));

	app.post("/send", async (c) => {
		const body = await c.req.text();
		if (new TextEncoder().encode(body).byteLength > MAX_BODY_BYTES) {
			return jsonReply({ error: "too_large" }, 413);
		}
		const verified = await verifySignedRequest(
			deps.key,
			{
				body,
				signature: c.req.header(SIGNATURE_HEADER) ?? "",
				timestamp: c.req.header(TIMESTAMP_HEADER) ?? "",
			},
			deps.now(),
		);
		if (!verified) {
			return jsonReply({ error: "unauthorized" }, 401);
		}
		const parsed = SendRequestSchema.safeParse(parseJson(body));
		if (!parsed.success) {
			return jsonReply({ error: "invalid_request" }, 400);
		}
		const reply = await deps.relay.send(parsed.data);
		return jsonReply(reply.body, reply.status);
	});

	app.notFound(() => jsonReply({ error: "not_found" }, 404));

	return app;
}
