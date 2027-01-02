import { describe, expect, it } from "vite-plus/test";

import { RelayReplyBodySchema, SendRequestSchema } from "../src/relay";

describe("중계 요청 계약", () => {
	it.each([
		{ to: "01012345678", text: "안내", idempotencyKey: "k" },
		{ to: "0212345678", text: "안내", idempotencyKey: "s1:receipt:1" },
	])("받는 요청: %j", (request) => {
		expect(SendRequestSchema.safeParse(request).success).toBe(true);
	});

	it.each([
		{ to: "010-1234-5678", text: "안내" },
		{ to: "01012345678", text: "" },
		{ to: "01012345678", text: "가".repeat(2001) },
		{ to: "01012345678", text: "안내", idempotencyKey: "" },
		{ to: "01012345678", text: "안내" },
		{ to: "01012345678" },
	])("거절하는 요청: %j", (request) => {
		expect(SendRequestSchema.safeParse(request).success).toBe(false);
	});
});

describe("중계 응답 계약", () => {
	it.each([
		{ messageId: "M1" },
		{ error: "upstream", upstreamStatus: 400 },
		{ error: "upstream_unreachable" },
		{ error: "upstream_timeout" },
	])("응답 본문: %j", (body) => {
		expect(RelayReplyBodySchema.safeParse(body).success).toBe(true);
	});
});
