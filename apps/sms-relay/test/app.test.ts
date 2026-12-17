import { importHmacKey } from "@jwc/common/crypto";
import { signedRequestHeaders } from "@jwc/common/signed-request";
import { describe, expect, it } from "vite-plus/test";

import { createApp, MAX_BODY_BYTES } from "../src/app";
import type { SendRequest } from "../src/send-request";

const NOW = Date.parse("2026-12-17T00:00:00.000Z");
const SECRET = "relay-secret-for-tests-only-0123456789";

async function setup() {
	const received: SendRequest[] = [];
	const app = createApp({
		relay: {
			send: (request) => {
				received.push(request);
				return Promise.resolve({ status: 200, body: { messageId: "M1" } });
			},
		},
		key: await importHmacKey(SECRET),
		now: () => NOW,
	});
	return { app, received };
}

async function signedPost(body: string, secret = SECRET, at = NOW) {
	const headers = await signedRequestHeaders(
		await importHmacKey(secret),
		body,
		at,
	);
	return new Request("http://relay/send", {
		method: "POST",
		headers: { ...headers, "content-type": "application/json" },
		body,
	});
}

const VALID = JSON.stringify({
	to: "01012345678",
	text: "안내",
	idempotencyKey: "k1",
});

describe("중계 HTTP", () => {
	it("상태 확인은 서명 없이 200", async () => {
		const { app } = await setup();
		const response = await app.request("/health");
		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toStrictEqual({ ok: true });
	});

	it("서명이 맞으면 중계 결과를 그대로 돌려준다", async () => {
		const { app, received } = await setup();
		const response = await app.fetch(await signedPost(VALID));
		expect(response.status).toBe(200);
		await expect(response.json()).resolves.toStrictEqual({ messageId: "M1" });
		expect(received).toStrictEqual([
			{ to: "01012345678", text: "안내", idempotencyKey: "k1" },
		]);
	});

	it("서명이 없거나 틀리거나 오래되면 401이고 중계하지 않는다", async () => {
		const { app, received } = await setup();
		const unsigned = new Request("http://relay/send", {
			method: "POST",
			body: VALID,
		});
		const requests = [
			unsigned,
			await signedPost(VALID, "other-secret"),
			await signedPost(VALID, SECRET, NOW - 10 * 60 * 1000),
		];
		const responses = await Promise.all(
			requests.map(async (request) => await app.fetch(request)),
		);
		expect(responses.map((response) => response.status)).toStrictEqual([
			401, 401, 401,
		]);
		expect(received).toHaveLength(0);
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

	it("다른 주소는 404", async () => {
		const { app } = await setup();
		const response = await app.request("/admin");
		expect(response.status).toBe(404);
	});
});
