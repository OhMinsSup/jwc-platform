import type { SolapiMessage } from "@jwc/solapi/client";
import { describe, expect, it } from "vite-plus/test";

import type { LogEvents } from "../../src/platform/log";
import { openIdempotencyStore } from "../../src/server/idempotency";
import { createRelay } from "../../src/server/relay";

const TO = "01012345678";
const TEXT = "신청이 접수되었습니다";

function setup(responses: (Response | Error)[]) {
	const sent: SolapiMessage[] = [];
	const logs: { event: string; fields: LogEvents[keyof LogEvents] }[] = [];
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
		log: (event, fields) => logs.push({ event, fields }),
	});
	return { relay, sent, logs };
}

describe("문자 중계", () => {
	it("발신번호를 붙여 Solapi로 보내고 messageId를 돌려준다", async () => {
		const { relay, sent } = setup([Response.json({ messageId: "M1" })]);
		const reply = await relay.send({ to: TO, text: TEXT });
		expect(reply).toStrictEqual({ status: 200, body: { messageId: "M1" } });
		expect(sent).toStrictEqual([{ to: TO, from: "0212345678", text: TEXT }]);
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

	it("거절(4xx)은 기억해서 같은 키로 다시 와도 Solapi를 부르지 않는다", async () => {
		const { relay, sent } = setup([new Response("bad", { status: 400 })]);
		const request = { to: TO, text: TEXT, idempotencyKey: "k1" };
		await relay.send(request);
		const again = await relay.send(request);
		expect(again.status).toBe(400);
		expect(sent).toHaveLength(1);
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

	it("기록에는 결과·시간·요청 id만 남고 번호·내용·키는 남지 않는다", async () => {
		const { relay, logs } = setup([Response.json({ messageId: "M1" })]);
		const request = { to: TO, text: TEXT, idempotencyKey: "secret-key" };
		await relay.send(request, { requestId: "req-1" });
		await relay.send(request);
		expect(logs).toStrictEqual([
			{
				event: "relay.send",
				fields: {
					status: 200,
					outcome: "sent",
					durationMs: 0,
					requestId: "req-1",
				},
			},
			{
				event: "relay.send",
				fields: { status: 200, outcome: "replayed", durationMs: 0 },
			},
		]);
		const printed = JSON.stringify(logs);
		for (const secret of [TO, TEXT, "secret-key"]) {
			expect(printed).not.toContain(secret);
		}
	});

	it("보낸 뒤 결과 기억에 실패해도 성공을 돌려준다 (실패로 알리면 Worker가 다시 보낸다)", async () => {
		const logs: string[] = [];
		const store = openIdempotencyStore(":memory:");
		const relay = createRelay({
			solapi: {
				send: () => Promise.resolve(Response.json({ messageId: "M1" })),
			},
			sender: "0212345678",
			store: {
				...store,
				save: () => {
					throw new RangeError("disk full");
				},
			},
			now: () => 0,
			log: (event, fields) => logs.push(`${event}:${JSON.stringify(fields)}`),
		});
		const reply = await relay.send({
			to: TO,
			text: TEXT,
			idempotencyKey: "k1",
		});
		expect(reply).toStrictEqual({ status: 200, body: { messageId: "M1" } });
		expect(logs[0]).toBe('relay.error:{"errorName":"RangeError"}');
	});
});
