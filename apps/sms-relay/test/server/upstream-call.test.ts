import { once } from "node:events";

import type { SolapiClient } from "@jwc/solapi/client";
import { describe, expect, it } from "vite-plus/test";

import { callUpstream } from "../../src/server/upstream-call";

const MESSAGE = { to: "01012345678", from: "0212345678", text: "안내" };

function replying(reply: () => Promise<Response>): SolapiClient {
	return { send: reply };
}

describe("Solapi 한 번 부르기", () => {
	it("성공 응답에서 messageId를 읽는다", async () => {
		const solapi = replying(() =>
			Promise.resolve(Response.json({ messageId: "M1" })),
		);
		await expect(callUpstream(solapi, MESSAGE)).resolves.toStrictEqual({
			kind: "response",
			status: 200,
			messageId: "M1",
		});
	});

	it("성공인데 본문이 JSON이 아니어도 성공으로 본다", async () => {
		const solapi = replying(() => Promise.resolve(new Response("ok")));
		await expect(callUpstream(solapi, MESSAGE)).resolves.toStrictEqual({
			kind: "response",
			status: 200,
			messageId: "",
		});
	});

	it("실패 상태는 본문 없이 상태만 돌려준다", async () => {
		const solapi = replying(() =>
			Promise.resolve(new Response("bad", { status: 400 })),
		);
		await expect(callUpstream(solapi, MESSAGE)).resolves.toStrictEqual({
			kind: "response",
			status: 400,
			messageId: "",
		});
	});

	it("연결 실패는 unreachable", async () => {
		const solapi = replying(() =>
			Promise.reject(new TypeError("fetch failed")),
		);
		await expect(callUpstream(solapi, MESSAGE)).resolves.toStrictEqual({
			kind: "unreachable",
		});
	});

	it("응답이 시간 제한을 넘으면 끊고 timeout", async () => {
		const solapi: SolapiClient = {
			// 응답 없이 기다리다 중단 신호가 오면 fetch처럼 TimeoutError로 실패한다
			send: async (_message, options) => {
				if (options?.signal) {
					await once(options.signal, "abort");
				}
				throw new DOMException("시간 초과", "TimeoutError");
			},
		};
		await expect(callUpstream(solapi, MESSAGE, 5)).resolves.toStrictEqual({
			kind: "timeout",
		});
	});
});
