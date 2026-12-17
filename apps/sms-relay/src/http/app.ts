import { SendRequestSchema } from "@jwc/sms/relay";
import { Hono } from "hono";

import type { Logger } from "../platform/log";
import type { Relay } from "../server/relay";
import type { RelayEnv } from "./env";
import {
	readSignedBody,
	rejection,
	requestIdMiddleware,
	sizeLimit,
} from "./middleware";

/**
 * HTTP 경계: 상관관계 id → 크기 제한(읽는 도중 차단) → 서명 → 형식 검사 → 유스케이스.
 * 예상하지 못한 오류는 이름만 기록하고 500 한 가지 문장으로 돌려준다 (스택·원문 비공개).
 */

export interface AppDeps {
	key: CryptoKey;
	log: Logger;
	now: () => number;
	relay: Pick<Relay, "send">;
	/** 상태 확인: 저장소에 질의할 수 있는가 */
	ready: () => Promise<boolean>;
}

function parseJson(text: string): unknown {
	try {
		return JSON.parse(text);
	} catch {
		return null;
	}
}

export function createApp(deps: AppDeps): Hono<RelayEnv> {
	const app = new Hono<RelayEnv>();
	app.use(requestIdMiddleware);

	app.get("/health", async () => {
		const ok = await deps.ready();
		return Response.json({ ok }, { status: ok ? 200 : 503 });
	});

	app.post("/send", sizeLimit(deps.log), async (c) => {
		const body = await readSignedBody(c, deps);
		if (body instanceof Response) {
			return body;
		}
		const requestId = c.get("requestId");
		const parsed = SendRequestSchema.safeParse(parseJson(body));
		if (!parsed.success) {
			return rejection(deps.log, "invalid_request", 400, requestId);
		}
		const reply = await deps.relay.send(parsed.data, { requestId });
		return Response.json(reply.body, { status: reply.status });
	});

	app.notFound(() => Response.json({ error: "not_found" }, { status: 404 }));

	app.onError((failure, c) => {
		const requestId = c.get("requestId");
		deps.log("relay.error", {
			errorName: failure.name,
			...(requestId ? { requestId } : {}),
		});
		return Response.json({ error: "internal" }, { status: 500 });
	});

	return app;
}
