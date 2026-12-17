import { z } from "zod";

/**
 * 중계 서버의 요청·응답 계약 (순수: I/O 없음).
 * Worker가 보내는 발송 요청. 번호는 숫자만(Worker가 이미 정규화한다).
 */
export const SendRequestSchema = z.object({
	to: z.string().regex(/^0\d{8,10}$/u),
	text: z.string().min(1).max(2000),
	idempotencyKey: z.string().min(1).max(200).optional(),
});

export type SendRequest = z.infer<typeof SendRequestSchema>;

/** 중계 응답 본문: 성공이면 messageId, 실패면 오류 코드 (Solapi 응답 원문은 돌려주지 않는다) */
export const RelayReplyBodySchema = z.union([
	z.object({ messageId: z.string() }),
	z.object({ error: z.literal("upstream"), upstreamStatus: z.number() }),
	z.object({ error: z.literal("upstream_unreachable") }),
	z.object({ error: z.literal("upstream_timeout") }),
]);

export interface RelayReply {
	body: z.infer<typeof RelayReplyBodySchema>;
	status: number;
}
