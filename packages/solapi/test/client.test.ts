import { createHmac } from "node:crypto";

import { jsonBody, recordingFetch } from "@jwc/common/testing";
import { describe, expect, it, vi } from "vite-plus/test";

import {
	createSolapiClient,
	messageIdOf,
	SOLAPI_SEND_URL,
	SOLAPI_TIMEOUT_MS,
} from "../src/client";

const credentials = { apiKey: "KEY", apiSecret: "SECRET" };
const FIXED_DATE = new Date("2026-11-02T00:00:00.000Z");
const MESSAGE = { to: "01012345678", from: "0212345678", text: "안녕하세요" };
const AUTH_HEADER =
	/^HMAC-SHA256 apiKey=(?<apiKey>[^,]+), date=(?<date>[^,]+), salt=(?<salt>[0-9a-f]{32}), signature=(?<signature>[0-9a-f]+)$/u;

describe("Solapi 클라이언트", () => {
	it("Authorization 헤더를 HMAC-SHA256(secret, date+salt)로 서명한다", async () => {
		const fake = recordingFetch([Response.json({ messageId: "M1" })]);
		const client = createSolapiClient(credentials, {
			fetch: fake.impl,
			now: () => FIXED_DATE,
		});
		await client.send(MESSAGE);
		const headers = new Headers(fake.calls[0]?.init.headers);
		const match = AUTH_HEADER.exec(headers.get("authorization") ?? "");
		const { apiKey, date, salt, signature } = match?.groups ?? {};
		const expected = createHmac("sha256", "SECRET")
			.update(`${date ?? ""}${salt ?? ""}`)
			.digest("hex");
		expect({ apiKey, date, signature }).toStrictEqual({
			apiKey: "KEY",
			date: FIXED_DATE.toISOString(),
			signature: expected,
		});
	});

	it("v4 발송 주소로 메시지 본문을 보내고 응답을 그대로 돌려준다", async () => {
		const reply = new Response("busy", { status: 503 });
		const fake = recordingFetch([reply]);
		const client = createSolapiClient(credentials, { fetch: fake.impl });
		const response = await client.send(MESSAGE);
		expect(response).toBe(reply);
		expect(fake.calls[0]?.url).toBe(SOLAPI_SEND_URL);
		expect(fake.calls[0]?.init.method).toBe("POST");
		expect(jsonBody(fake.calls[0])).toStrictEqual({ message: MESSAGE });
	});

	it("요청마다 다른 salt를 쓴다", async () => {
		const fake = recordingFetch([Response.json({}), Response.json({})]);
		const client = createSolapiClient(credentials, { fetch: fake.impl });
		await client.send(MESSAGE);
		await client.send(MESSAGE);
		const salts = fake.calls.map(
			(call) =>
				AUTH_HEADER.exec(
					new Headers(call.init.headers).get("authorization") ?? "",
				)?.groups?.salt,
		);
		expect(salts[0]).not.toBe(salts[1]);
	});

	it("시간 제한을 넘으면 요청을 끊는다", async () => {
		const stop = new AbortController();
		const limit = vi.spyOn(AbortSignal, "timeout").mockReturnValue(stop.signal);
		const fake = recordingFetch([Response.json({})]);
		const client = createSolapiClient(credentials, { fetch: fake.impl });
		await client.send(MESSAGE);
		expect(limit).toHaveBeenCalledWith(SOLAPI_TIMEOUT_MS);
		expect(fake.calls[0]?.init.signal).toBe(stop.signal);
		limit.mockRestore();
	});
});

describe("발송 응답 식별자", () => {
	it("messageId, 없으면 groupId, 둘 다 없거나 형식이 다르면 빈 문자열", () => {
		expect(messageIdOf({ messageId: "M1", groupId: "G1" })).toBe("M1");
		expect(messageIdOf({ groupId: "G1" })).toBe("G1");
		expect(messageIdOf({})).toBe("");
		expect(messageIdOf("oops")).toBe("");
		expect(messageIdOf({ messageId: 3 })).toBe("");
	});
});
