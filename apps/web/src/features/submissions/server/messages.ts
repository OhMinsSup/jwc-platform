import { NotificationKindSchema } from "@jwc/form-core/definition/definition";
import { z } from "zod";

export const SMS_MESSAGE_VERSION = 2;

/**
 * sms 큐 메시지 계약: 렌더링이 끝난 문자 1건.
 * 수신 번호·문자 본문·조회 권한 ID·멱등 키는 암호문(payload)에만 싣는다.
 */
export const SmsMessageSchema = z.object({
	version: z.literal(SMS_MESSAGE_VERSION),
	/** encryptJson(SmsNotification) */
	payload: z.string(),
	/** 메시지를 만든 요청의 requestId (로그 상관관계). 개인정보 아님 */
	traceId: z.string().optional(),
});
export type SmsMessage = z.infer<typeof SmsMessageSchema>;

/** 복호화한 payload. 열람 권한과 발송 문맥도 AES-GCM 인증 범위에 든다. */
export const SmsNotificationSchema = z.object({
	idempotencyKey: z.string(),
	kind: NotificationKindSchema,
	submissionId: z.string(),
	text: z.string(),
	to: z.string(),
});
export type SmsNotification = z.infer<typeof SmsNotificationSchema>;
