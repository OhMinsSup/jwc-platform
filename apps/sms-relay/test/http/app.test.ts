import { importHmacKey } from "@jwc/common/crypto";
import { signedRequestHeaders } from "@jwc/common/signed-request";
import type { SendRequest } from "@jwc/sms/relay";
import { describe, expect, it } from "vite-plus/test";

import { createApp } from "../../src/http/app";
import { MAX_BODY_BYTES } from "../../src/http/middleware";
import type { LogEvents } from "../../src/platform/log";
import type { SendContext } from "../../src/server/relay";

const NOW = Date.parse("2026-12-17T00:00:00.000Z");
const SECRET = "relay-secret-for-tests-only-0123456789";

interface SetupOptions {
	failWith?: Error;
	ready?: boolean;
}

async function setup(options: SetupOptions = {}) {
	const received: { request: SendRequest; context?: SendContext }[] = [];
	const logs: { event: string; fields: LogEvents[keyof LogEvents] }[] = [];
	const app = createApp({
		relay: {
			send: (request, context) => {
				received.push({ request, context });
				if (options.failWith) {
					return Promise.reject(options.failWith);
				}
				return Promise.resolve({ status: 200, body: { messageId: "M1" } });
			},
		},
		key: await importHmacKey(SECRET),
		now: () => NOW,
		log: (event, fields) => logs.push({ event, fields }),
		ready: () => Promise.resolve(options.ready ?? true),
	});
	return { app, received, logs };
}

async function signedPost(
	body: string,
	{ secret = SECRET, at = NOW, requestId = "" } = {},
) {
	const headers = await signedRequestHeaders(
		await importHmacKey(secret),
		body,
		at,
	);
	return new Request("http://relay/send", {
		method: "POST",
		headers: {
			...headers,
			"content-type": "application/json",
			...(requestId ? { "x-request-id": requestId } : {}),
		},
		body,
	});
}

const VALID = JSON.stringify({
	to: "01012345678",
	text: "안내",
	idempotencyKey: "k1",
});

describe("중계 HTTP: 상태 확인", () => {
	it("저장소가 살아 있으면 200, 아니면 503 (서명 없이)", async () => {
		const up = await setup();
		const down = await setup({ ready: false });
		const okResponse = await up.app.request("/health");
		const downResponse = await down.app.request("/health");
		expect(okResponse.status).toBe(200);
		await expect(okResponse.json()).resolves.toStrictEqual({ ok: true });
		expect(downResponse.status).toBe(503);
	});
});

describe("중계 HTTP: 발송", () => {
	it("서명이 맞으면 중계 결과를 돌려주고 요청 id를 유스케이스에 넘긴다", async () => {
		const { app, received } = await setup();
		const response = await app.fetch(
			await signedPost(VALID, { requestId: "req-1" }),
		);
		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toStrictEqual({ messageId: "M1" });
		expect(received).toStrictEqual([
			{
				request: { to: "01012345678", text: "안내", idempotencyKey: "k1" },
				context: { requestId: "req-1" },
			},
		]);
	});

	it("형식이 틀린 요청 id는 버린다", async () => {
		const { app, received } = await setup();
		await app.fetch(await signedPost(VALID, { requestId: "bad id <script>" }));
		expect(received[0]?.context).toStrictEqual({ requestId: undefined });
	});

	it("서명이 없거나 틀리거나 오래되면 401이고 중계하지 않는다", async () => {
		const { app, received, logs } = await setup();
		const unsigned = new Request("http://relay/send", {
			method: "POST",
			body: VALID,
		});
		const requests = [
			unsigned,
			await signedPost(VALID, { secret: "other-secret" }),
			await signedPost(VALID, { at: NOW - 10 * 60 * 1000 }),
		];
		const responses = await Promise.all(
			requests.map(async (request) => await app.fetch(request)),
		);
		expect(responses.map((response) => response.status)).toStrictEqual([
			401, 401, 401,
		]);
		expect(received).toHaveLength(0);
		expect(logs.map((entry) => entry.event)).toStrictEqual([
			"relay.rejected",
			"relay.rejected",
			"relay.rejected",
		]);
	});

	it("서명은 맞아도 본문 형식이 틀리면 400", async () => {
		const { app, received } = await setup();
		const bodies = [
			"not json",
			JSON.stringify({ to: "010-1234-5678", text: "안내" }),
			JSON.stringify({ to: "01012345678", text: "" }),
			JSON.stringify({ to: "01012345678" }),
		];
		const responses = await Promise.all(
			bodies.map(async (body) => await app.fetch(await signedPost(body))),
		);
		expect(responses.map((response) => response.status)).toStrictEqual([
			400, 400, 400, 400,
		]);
		expect(received).toHaveLength(0);
	});

	it("본문이 너무 크면 서명 확인 전에 413", async () => {
		const { app } = await setup();
		const body = JSON.stringify({
			to: "01012345678",
			text: "가".repeat(MAX_BODY_BYTES),
		});
		const response = await app.fetch(await signedPost(body));
		expect(response.status).toBe(413);
	});

	it("길이를 밝히지 않은 큰 스트림 본문도 413 (끝까지 읽지 않는다)", async () => {
		const { app } = await setup();
		const chunk = new Uint8Array(1024).fill(97);
		let pulled = 0;
		const stream = new ReadableStream<Uint8Array>({
			pull(controller) {
				pulled += 1;
				controller.enqueue(chunk);
			},
		});
		const request = new Request("http://relay/send", {
			method: "POST",
			body: stream,
			duplex: "half",
		});
		const response = await app.fetch(request);
		expect(response.status).toBe(413);
		expect(pulled).toBeLessThan(64);
	});

	it("예상하지 못한 오류는 500 한 문장, 기록에는 오류 이름만", async () => {
		const failure = new RangeError("내부 세부 내용 01012345678");
		const { app, logs } = await setup({ failWith: failure });
		const response = await app.fetch(
			await signedPost(VALID, { requestId: "req-9" }),
		);
		expect(response.status).toBe(500);
		await expect(response.json()).resolves.toStrictEqual({ error: "internal" });
		expect(logs).toStrictEqual([
			{
				event: "relay.error",
				fields: { errorName: "RangeError", requestId: "req-9" },
			},
		]);
	});

	it("다른 주소는 404", async () => {
		const { app } = await setup();
		const response = await app.request("/admin");
		expect(response.status).toBe(404);
	});
});
