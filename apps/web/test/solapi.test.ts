import { createHmac } from "node:crypto";

import { jsonBody, recordingFetch, rejectionOf } from "@jwc/common/testing";
import { describe, expect, it } from "vite-plus/test";

import {
	createSolapiSender,
	SmsSendError,
} from "../src/platform/server/solapi";

const config = { apiKey: "KEY", apiSecret: "SECRET", sender: "0212345678" };
const FIXED_DATE = new Date("2026-11-02T00:00:00.000Z");
const AUTH_HEADER =
	/^HMAC-SHA256 apiKey=(?<apiKey>[^,]+), date=(?<date>[^,]+), salt=(?<salt>[0-9a-f]+), signature=(?<signature>[0-9a-f]+)$/u;

/** 주어진 상태 코드로 실패하는 전송의 오류 */
function sendError(status: number) {
	return rejectionOf(
		createSolapiSender(
			config,
			recordingFetch([new Response("x", { status })]).impl,
		).send("01012345678", "x"),
		SmsSendError,
	);
}

describe("Solapi 클라이언트", () => {
	it("실제 요청의 Authorization 헤더를 HMAC-SHA256(secret, date+salt)로 서명한다", async () => {
		const fake = recordingFetch([Response.json({ messageId: "M1" })]);
		await createSolapiSender(config, fake.impl, () => FIXED_DATE).send(
			"01012345678",
			"안녕하세요",
		);
		const headers = new Headers(fake.calls[0]?.init?.headers);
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

	it("발신번호와 본문을 담아 전송하고 messageId를 돌려준다", async () => {
		const fake = recordingFetch([Response.json({ messageId: "M1" })]);
		const result = await createSolapiSender(config, fake.impl).send(
			"01012345678",
			"안녕하세요",
		);
		expect(result.messageId).toBe("M1");
		expect(jsonBody(fake.calls[0])).toStrictEqual({
			message: { to: "01012345678", from: "0212345678", text: "안녕하세요" },
		});
	});

	it("4xx는 재시도 불가, 5xx는 재시도 가능", async () => {
		const clientError = await sendError(400);
		const serverError = await sendError(500);
		expect(clientError.retryable).toBe(false);
		expect(serverError.retryable).toBe(true);
	});
});
