import { z } from "zod";

export const RELAY_SEND_PATH = "/send";
export const REQUEST_ID_HEADER = "x-request-id";

export const SendRequestSchema = z.object({
	to: z.string().regex(/^0\d{8,10}$/u),
	text: z.string().min(1).max(2000),
	idempotencyKey: z.string().min(1).max(200),
});

export type SendRequest = z.infer<typeof SendRequestSchema>;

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
