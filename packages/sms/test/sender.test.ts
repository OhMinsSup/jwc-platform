import { createHmac } from "node:crypto";

import { importHmacKey } from "@jwc/common/crypto";
import { verifySignedRequest } from "@jwc/common/signed-request";
import { jsonBody, recordingFetch, rejectionOf } from "@jwc/common/testing";
import { describe, expect, it } from "vite-plus/test";

import { SendRequestSchema } from "../src/relay";
import {
	createRelaySender,
	createSolapiSender,
	loggingSender,
	SmsSendError,
} from "../src/sender";

const SOLAPI = { apiKey: "KEY", apiSecret: "SECRET", sender: "0212345678" };
const RELAY = {
	url: "https://relay.example.org",
	secret: "relay-secret-for-tests-only-0123456789",
};
const NOW = Date.parse("2026-12-17T00:00:00.000Z");
const AUTH_HEADER =
	/^HMAC-SHA256 apiKey=(?<apiKey>[^,]+), date=(?<date>[^,]+), salt=(?<salt>[0-9a-f]+), signature=(?<signature>[0-9a-f]+)$/u;

function headerOf(call: { init: RequestInit } | undefined, name: string) {
	return new Headers(call?.init.headers).get(name);
}

async function sentThroughRelay() {
	const fake = recordingFetch([Response.json({ messageId: "M1" })]);
	const sender = createRelaySender(RELAY, {
		fetch: fake.impl,
		now: () => NOW,
	});
	const result = await sender.send("01012345678", "안내", {
		idempotencyKey: "s1:receipt:1",
		requestId: "req-1",
	});
	const [call] = fake.calls;
	return { result, call };
}

describe("Solapi 직접 발송기", () => {
	it("발신번호와 본문을 담아 서명해 보내고 messageId를 돌려준다", async () => {
		const fake = recordingFetch([Response.json({ messageId: "M1" })]);
		const sender = createSolapiSender(SOLAPI, {
			fetch: fake.impl,
			now: () => new Date(NOW),
		});
		await expect(
			sender.send("01012345678", "안녕하세요"),
		).resolves.toStrictEqual({ messageId: "M1" });
		expect(jsonBody(fake.calls[0])).toStrictEqual({
			message: { to: "01012345678", from: "0212345678", text: "안녕하세요" },
		});
		const groups =
			AUTH_HEADER.exec(headerOf(fake.calls[0], "authorization") ?? "")
				?.groups ?? {};
		const expected = createHmac("sha256", "SECRET")
			.update(`${groups.date ?? ""}${groups.salt ?? ""}`)
			.digest("hex");
		expect(groups.signature).toBe(expected);
	});

	it.each([
		{ status: 400, retryable: false },
		{ status: 429, retryable: true },
		{ status: 500, retryable: true },
	])("HTTP $status → 재시도 $retryable", async ({ status, retryable }) => {
		const fake = recordingFetch([new Response("x", { status })]);
		const sender = createSolapiSender(SOLAPI, { fetch: fake.impl });
		const error = await rejectionOf(
			sender.send("01012345678", "x"),
			SmsSendError,
		);
		expect(error.retryable).toBe(retryable);
	});

	it("성공인데 본문을 못 읽어도 성공으로 본다 (다시 보내면 중복 발송)", async () => {
		const fake = recordingFetch([new Response("not json")]);
		const sender = createSolapiSender(SOLAPI, { fetch: fake.impl });
		await expect(sender.send("01012345678", "x")).resolves.toStrictEqual({
			messageId: "",
		});
	});

	it("시간 제한 신호를 붙여 보낸다", async () => {
		const fake = recordingFetch([Response.json({ messageId: "M1" })]);
		const sender = createSolapiSender(SOLAPI, { fetch: fake.impl });
		await sender.send("01012345678", "x");
		expect(fake.calls[0]?.init.signal).toBeInstanceOf(AbortSignal);
	});

	it("연결 실패는 재시도할 수 있는 실패다", async () => {
		const sender = createSolapiSender(SOLAPI, {
			fetch: () => Promise.reject(new TypeError("fetch failed")),
		});
		const error = await rejectionOf(
			sender.send("01012345678", "x"),
			SmsSendError,
		);
		expect(error.retryable).toBe(true);
	});
});

describe("중계 서버 발송기", () => {
	it("멱등 키·요청 id를 실어 /send로 보내고 messageId를 돌려준다", async () => {
		const { result, call } = await sentThroughRelay();
		expect(result).toStrictEqual({ messageId: "M1" });
		expect(call?.url).toBe("https://relay.example.org/send");
		expect(jsonBody(call)).toStrictEqual({
			to: "01012345678",
			text: "안내",
			idempotencyKey: "s1:receipt:1",
		});
		expect(headerOf(call, "x-request-id")).toBe("req-1");
	});

	it("본문 원문에 대한 서명을 실어 중계 서버 확인을 통과한다", async () => {
		const { call } = await sentThroughRelay();
		const body = call?.init.body;
		const verified = await verifySignedRequest(
			await importHmacKey(RELAY.secret),
			{
				body: typeof body === "string" ? body : "",
				signature: headerOf(call, "x-jwc-signature") ?? "",
				timestamp: headerOf(call, "x-jwc-timestamp") ?? "",
			},
			NOW,
		);
		expect(call?.init.method).toBe("POST");
		expect(verified).toBe(true);
	});

	it("멱등 키가 없으면 보낼 때마다 새 무작위 키를 붙인다", async () => {
		const fake = recordingFetch([
			Response.json({ messageId: "M1" }),
			Response.json({ messageId: "M2" }),
		]);
		const sender = createRelaySender(RELAY, { fetch: fake.impl });
		await sender.send("01012345678", "안내");
		await sender.send("01012345678", "안내");
		const keys = fake.calls.map(
			(call) => SendRequestSchema.parse(jsonBody(call)).idempotencyKey,
		);
		expect(keys).toHaveLength(2);
		expect(new Set(keys).size).toBe(2);
	});

	it("요청 id를 주지 않으면 deps.requestId 값을 쓴다", async () => {
		const fake = recordingFetch([Response.json({ messageId: "M1" })]);
		const sender = createRelaySender(RELAY, {
			fetch: fake.impl,
			requestId: () => "scope-req",
		});
		await sender.send("01012345678", "안내");
		expect(headerOf(fake.calls[0], "x-request-id")).toBe("scope-req");
	});

	it("요청 id가 없으면 헤더에서 뺀다", async () => {
		const fake = recordingFetch([Response.json({ messageId: "M1" })]);
		const sender = createRelaySender(RELAY, { fetch: fake.impl });
		await sender.send("01012345678", "안내");
		expect(headerOf(fake.calls[0], "x-request-id")).toBeNull();
	});

	it.each([
		{ status: 400, retryable: false },
		{ status: 401, retryable: false },
		{ status: 413, retryable: false },
		{ status: 429, retryable: true },
		{ status: 500, retryable: true },
		{ status: 502, retryable: true },
		{ status: 503, retryable: true },
		{ status: 504, retryable: true },
	])("HTTP $status → 재시도 $retryable", async ({ status, retryable }) => {
		const fake = recordingFetch([
			Response.json({ error: "upstream" }, { status }),
		]);
		const sender = createRelaySender(RELAY, { fetch: fake.impl });
		const error = await rejectionOf(
			sender.send("01012345678", "x"),
			SmsSendError,
		);
		expect(error.retryable).toBe(retryable);
	});

	it("중계 서버에 닿지 못하거나 시간이 넘으면 재시도할 수 있는 실패다", async () => {
		const sender = createRelaySender(RELAY, {
			fetch: () =>
				Promise.reject(new DOMException("시간 초과", "TimeoutError")),
		});
		const error = await rejectionOf(
			sender.send("01012345678", "x"),
			SmsSendError,
		);
		expect(error.retryable).toBe(true);
	});

	it("성공인데 본문 형식이 다르면 빈 messageId로 성공 처리한다", async () => {
		const fake = recordingFetch([new Response("ok")]);
		const sender = createRelaySender(RELAY, { fetch: fake.impl });
		await expect(sender.send("01012345678", "x")).resolves.toStrictEqual({
			messageId: "",
		});
	});

	it("중계 주소 끝에 / 가 있어도 /send로 보낸다", async () => {
		const fake = recordingFetch([Response.json({ messageId: "M1" })]);
		const sender = createRelaySender(
			{ ...RELAY, url: "https://relay.example.org/" },
			{ fetch: fake.impl },
		);
		await sender.send("01012345678", "x");
		expect(fake.calls[0]?.url).toBe("https://relay.example.org/send");
	});
});

describe("로그 발송기", () => {
	it("보내지 않고 성공 처리한다", async () => {
		await expect(loggingSender.send("01012345678", "x")).resolves.toStrictEqual(
			{
				messageId: "logged",
			},
		);
	});
});
