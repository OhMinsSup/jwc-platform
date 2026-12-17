import type { SolapiMessage } from "@jwc/solapi/client";
import { describe, expect, it } from "vite-plus/test";

import { openIdempotencyStore } from "../src/idempotency";
import { createRelay } from "../src/relay";
import type { RelayLogEntry } from "../src/relay";

const TO = "01012345678";
const TEXT = "신청이 접수되었습니다";

function setup(responses: (Response | Error)[]) {
	const sent: SolapiMessage[] = [];
	const logs: RelayLogEntry[] = [];
	const relay = createRelay({
		solapi: {
			send: (message) => {
				sent.push(message);
				const next = responses.shift();
				if (!next) {
					return Promise.reject(new Error("예상하지 못한 발송"));
				}
				return next instanceof Error
					? Promise.reject(next)
					: Promise.resolve(next);
			},
		},
		sender: "0212345678",
		store: openIdempotencyStore(":memory:"),
		now: () => 0,
		log: (entry) => logs.push(entry),
	});
	return {
		relay,
		sent,
		logs,
	};
}

describe("문자 중계", () => {
	it("발신번호를 붙여 Solapi로 보내고 messageId를 돌려준다", async () => {
		const { relay, sent } = setup([Response.json({ messageId: "M1" })]);
		const reply = await relay.send({ to: TO, text: TEXT });
		expect(reply).toStrictEqual({ status: 200, body: { messageId: "M1" } });
		expect(sent).toStrictEqual([{ to: TO, from: "0212345678", text: TEXT }]);
	});

	it("Solapi 상태 코드를 그대로 돌려준다 (재시도 판단은 Worker가 한다)", async () => {
		const { relay } = setup([
			new Response("busy", { status: 503 }),
			new Response("bad", { status: 400 }),
		]);
		await expect(relay.send({ to: TO, text: TEXT })).resolves.toStrictEqual({
			status: 503,
			body: { error: "upstream", upstreamStatus: 503 },
		});
		await expect(relay.send({ to: TO, text: TEXT })).resolves.toStrictEqual({
			status: 400,
			body: { error: "upstream", upstreamStatus: 400 },
		});
	});

	it("Solapi에 닿지 못하면 502로 돌려준다", async () => {
		const { relay } = setup([new TypeError("fetch failed")]);
		await expect(relay.send({ to: TO, text: TEXT })).resolves.toStrictEqual({
			status: 502,
			body: { error: "upstream_unreachable" },
		});
	});

	it("같은 idempotencyKey는 Solapi를 한 번만 부르고 처음 결과를 돌려준다", async () => {
		const { relay, sent } = setup([Response.json({ messageId: "M1" })]);
		const request = { to: TO, text: TEXT, idempotencyKey: "k1" };
		const first = await relay.send(request);
		const second = await relay.send(request);
		expect(second).toStrictEqual(first);
		expect(sent).toHaveLength(1);
	});

	it("같은 키로 동시에 들어온 요청도 한 번만 보낸다", async () => {
		const { relay, sent } = setup([Response.json({ messageId: "M1" })]);
		const request = { to: TO, text: TEXT, idempotencyKey: "k1" };
		const [a, b] = await Promise.all([
			relay.send(request),
			relay.send(request),
		]);
		expect(a).toStrictEqual(b);
		expect(sent).toHaveLength(1);
	});

	it("재시도할 수 있는 실패는 기억하지 않아 다음 요청이 다시 보낸다", async () => {
		const { relay, sent } = setup([
			new Response("busy", { status: 503 }),
			Response.json({ messageId: "M2" }),
		]);
		const request = { to: TO, text: TEXT, idempotencyKey: "k1" };
		await relay.send(request);
		const retried = await relay.send(request);
		expect(retried.body).toStrictEqual({ messageId: "M2" });
		expect(sent).toHaveLength(2);
	});

	it("키가 없으면 매번 보낸다 (관리자 인증 문자)", async () => {
		const { relay, sent } = setup([
			Response.json({ messageId: "M1" }),
			Response.json({ messageId: "M2" }),
		]);
		await relay.send({ to: TO, text: TEXT });
		await relay.send({ to: TO, text: TEXT });
		expect(sent).toHaveLength(2);
	});

	it("기록에는 결과와 걸린 시간만 남고 번호·내용·키는 남지 않는다", async () => {
		const { relay, logs } = setup([Response.json({ messageId: "M1" })]);
		await relay.send({ to: TO, text: TEXT, idempotencyKey: "secret-key" });
		await relay.send({ to: TO, text: TEXT, idempotencyKey: "secret-key" });
		expect(logs).toStrictEqual([
			{ event: "sms.relay", status: 200, outcome: "sent", durationMs: 0 },
			{ event: "sms.relay", status: 200, outcome: "replayed", durationMs: 0 },
		]);
		const printed = JSON.stringify(logs);
		for (const secret of [TO, TEXT, "secret-key"]) {
			expect(printed).not.toContain(secret);
		}
	});
});
