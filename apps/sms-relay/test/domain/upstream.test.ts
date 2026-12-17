import { describe, expect, it } from "vite-plus/test";

import { decideUpstream } from "../../src/domain/upstream";
import type { UpstreamResult } from "../../src/domain/upstream";

const response = (status: number, messageId = ""): UpstreamResult => ({
	kind: "response",
	status,
	messageId,
});

describe("Solapi 결과 → 중계 응답 표", () => {
	it.each([
		{
			name: "성공은 200 messageId, 기억함",
			result: response(200, "M1"),
			expected: {
				reply: { status: 200, body: { messageId: "M1" } },
				remember: true,
				outcome: "sent",
			},
		},
		{
			name: "2xx는 모두 성공으로 200",
			result: response(201, "M2"),
			expected: {
				reply: { status: 200, body: { messageId: "M2" } },
				remember: true,
				outcome: "sent",
			},
		},
		{
			name: "거절(4xx)은 상태 그대로, 다시 보내도 같으니 기억함",
			result: response(400),
			expected: {
				reply: {
					status: 400,
					body: { error: "upstream", upstreamStatus: 400 },
				},
				remember: true,
				outcome: "failed",
			},
		},
		{
			name: "429는 재시도 대상이라 기억하지 않음",
			result: response(429),
			expected: {
				reply: {
					status: 429,
					body: { error: "upstream", upstreamStatus: 429 },
				},
				remember: false,
				outcome: "failed",
			},
		},
		{
			name: "5xx는 재시도 대상이라 기억하지 않음",
			result: response(503),
			expected: {
				reply: {
					status: 503,
					body: { error: "upstream", upstreamStatus: 503 },
				},
				remember: false,
				outcome: "failed",
			},
		},
		{
			name: "연결 실패는 502",
			result: { kind: "unreachable" },
			expected: {
				reply: { status: 502, body: { error: "upstream_unreachable" } },
				remember: false,
				outcome: "failed",
			},
		},
		{
			name: "시간 초과는 504",
			result: { kind: "timeout" },
			expected: {
				reply: { status: 504, body: { error: "upstream_timeout" } },
				remember: false,
				outcome: "failed",
			},
		},
	] as const)("$name", ({ result, expected }) => {
		expect(decideUpstream(result)).toStrictEqual(expected);
	});
});
