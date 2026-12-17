import { z } from "zod";

/**
 * 웹푸시 큐 메시지 계약 (암호문 payload + D1 구독 row id).
 */

export const PUSH_MESSAGE_VERSION = 1 as const;

const PushKindSchema = z.enum(["payment_confirmed", "announcement"]);
export type PushKind = z.infer<typeof PushKindSchema>;

export const PushQueueMessageSchema = z.object({
	version: z.literal(PUSH_MESSAGE_VERSION),
	kind: PushKindSchema,
	subscriptionId: z.string().min(1).max(64),
	payload: z.string().min(1),
	traceId: z.string().optional(),
});
export type PushQueueMessage = z.infer<typeof PushQueueMessageSchema>;

export const DecryptedPushPayloadSchema = z.object({
	title: z.string().min(1).max(120),
	body: z.string().min(1).max(400),
	url: z.string().startsWith("/"),
});
