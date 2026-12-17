import { describe, expect, it } from "vite-plus/test";

import { createJsonLogger } from "../../src/platform/log";

describe("로그 카탈로그", () => {
	it("시각·이벤트·필드를 한 줄 JSON으로 쓴다", () => {
		const lines: string[] = [];
		const log = createJsonLogger(
			(line) => lines.push(line),
			() => Date.parse("2026-12-17T00:00:00.000Z"),
		);
		log("relay.rejected", { reason: "unauthorized", requestId: "r1" });
		expect(lines).toHaveLength(1);
		expect(JSON.parse(lines[0] ?? "")).toStrictEqual({
			time: "2026-12-17T00:00:00.000Z",
			event: "relay.rejected",
			reason: "unauthorized",
			requestId: "r1",
		});
	});
});
