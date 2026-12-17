import { describe, expect, it } from "vite-plus/test";

import { importHmacKey } from "../src/crypto";
import {
	SIGNATURE_HEADER,
	SIGNATURE_MAX_SKEW_MS,
	signedRequestHeaders,
	signRequestBody,
	TIMESTAMP_HEADER,
	verifySignedRequest,
} from "../src/signed-request";

const NOW = Date.parse("2026-12-17T00:00:00.000Z");
const BODY = JSON.stringify({ to: "01000000000", text: "안내" });

async function signedAt(timestamp: number, body = BODY, secret = "secret") {
	const key = await importHmacKey(secret);
	return {
		body,
		timestamp: String(timestamp),
		signature: await signRequestBody(key, String(timestamp), body),
	};
}

describe("서명된 요청", () => {
	it("같은 비밀·시각·본문으로 만든 서명은 통과한다", async () => {
		const key = await importHmacKey("secret");
		const request = await signedAt(NOW);
		await expect(verifySignedRequest(key, request, NOW)).resolves.toBe(true);
	});

	it("본문이 한 글자라도 바뀌면 거절한다", async () => {
		const key = await importHmacKey("secret");
		const request = await signedAt(NOW);
		const tampered = { ...request, body: `${request.body} ` };
		await expect(verifySignedRequest(key, tampered, NOW)).resolves.toBe(false);
	});

	it("시각을 바꿔 다시 보내면 거절한다", async () => {
		const key = await importHmacKey("secret");
		const request = await signedAt(NOW);
		const moved = { ...request, timestamp: String(NOW + 1) };
		await expect(verifySignedRequest(key, moved, NOW)).resolves.toBe(false);
	});

	it("다른 비밀로 만든 서명은 거절한다", async () => {
		const key = await importHmacKey("secret");
		const request = await signedAt(NOW, BODY, "other");
		await expect(verifySignedRequest(key, request, NOW)).resolves.toBe(false);
	});

	it("허용 시간 차이(5분)를 넘으면 앞뒤 모두 거절한다", async () => {
		const key = await importHmacKey("secret");
		const edge = await signedAt(NOW - SIGNATURE_MAX_SKEW_MS);
		const old = await signedAt(NOW - SIGNATURE_MAX_SKEW_MS - 1);
		const future = await signedAt(NOW + SIGNATURE_MAX_SKEW_MS + 1);
		await expect(verifySignedRequest(key, edge, NOW)).resolves.toBe(true);
		await expect(verifySignedRequest(key, old, NOW)).resolves.toBe(false);
		await expect(verifySignedRequest(key, future, NOW)).resolves.toBe(false);
	});

	it("숫자가 아닌 시각과 빈 서명은 거절한다", async () => {
		const key = await importHmacKey("secret");
		const request = await signedAt(NOW);
		await expect(
			verifySignedRequest(key, { ...request, timestamp: "abc" }, NOW),
		).resolves.toBe(false);
		await expect(
			verifySignedRequest(key, { ...request, signature: "" }, NOW),
		).resolves.toBe(false);
	});

	it("hex 64자가 아닌 서명은 확인 전에 거절한다", async () => {
		const key = await importHmacKey("secret");
		const request = await signedAt(NOW);
		const malformed = [
			request.signature.slice(2),
			request.signature.toUpperCase(),
			`${request.signature.slice(0, -1)}g`,
		];
		const results = await Promise.all(
			malformed.map((signature) =>
				verifySignedRequest(key, { ...request, signature }, NOW),
			),
		);
		expect(results).toStrictEqual([false, false, false]);
	});

	it("보내는 쪽 헤더는 받는 쪽 확인을 통과한다", async () => {
		const key = await importHmacKey("secret");
		const headers = await signedRequestHeaders(key, BODY, NOW);
		const parts = {
			body: BODY,
			signature: headers[SIGNATURE_HEADER] ?? "",
			timestamp: headers[TIMESTAMP_HEADER] ?? "",
		};
		expect(parts.timestamp).toBe(String(NOW));
		await expect(verifySignedRequest(key, parts, NOW)).resolves.toBe(true);
	});
});
