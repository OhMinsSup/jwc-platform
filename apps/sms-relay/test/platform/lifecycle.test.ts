import { setTimeout as wait } from "node:timers/promises";

import { describe, expect, it } from "vite-plus/test";

import { createShutdown } from "../../src/platform/lifecycle";

function setup(closeServer: () => Promise<void>) {
	const steps: string[] = [];
	const shutdown = createShutdown({
		closeServer: async () => {
			steps.push("closeServer");
			await closeServer();
		},
		closeStore: () => steps.push("closeStore"),
		exit: (code) => steps.push(`exit:${code}`),
		log: (event, fields) => steps.push(`${event}:${JSON.stringify(fields)}`),
		timeoutMs: 20,
	});
	return { shutdown, steps };
}

describe("정상 종료", () => {
	it("서버를 닫고 → DB를 닫고 → 0으로 끝낸다", async () => {
		const { shutdown, steps } = setup(() => Promise.resolve());
		await shutdown("SIGTERM");
		expect(steps).toStrictEqual([
			'relay.stopping:{"signal":"SIGTERM"}',
			"closeServer",
			"closeStore",
			'relay.stopped:{"drained":true}',
			"exit:0",
		]);
	});

	it("진행 중인 요청이 시간 안에 안 끝나면 DB를 닫고 1로 끝낸다", async () => {
		const { shutdown, steps } = setup(async () => {
			await wait(60_000, null, { ref: false });
		});
		await shutdown("SIGTERM");
		expect(steps.slice(-3)).toStrictEqual([
			"closeStore",
			'relay.stopped:{"drained":false}',
			"exit:1",
		]);
	});

	it("두 번째 신호는 무시한다", async () => {
		const { shutdown, steps } = setup(() => Promise.resolve());
		await Promise.all([shutdown("SIGTERM"), shutdown("SIGINT")]);
		expect(steps.filter((step) => step.startsWith("exit"))).toStrictEqual([
			"exit:0",
		]);
	});
});
