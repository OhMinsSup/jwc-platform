import { decryptJson, encryptJson } from "@jwc/common/crypto";
import { randomId } from "@jwc/common/encoding";
import type { Answers } from "@jwc/form-core/answers/value";
import { NotificationKindSchema } from "@jwc/form-core/definition/definition";
import type {
	FormDefinition,
	NotificationKind,
} from "@jwc/form-core/definition/definition";
import { currentRequestId } from "@jwc/observability/scope";
import { queues } from "void/queues";

import { log } from "../../../platform/server/log";
import {
	dataKeys,
	smsMode,
	smsSender,
	submissionLink,
} from "../../../platform/server/runtime";
import { composeSms } from "../domain/submission-plan";
import type { NotificationIntent } from "../domain/submission-plan";
import {
	SMS_MESSAGE_VERSION,
	SmsMessageSchema,
	SmsNotificationSchema,
	SmsPayloadSchema,
} from "./messages";
import type { QueuedSmsMessage, SmsMessage, SmsNotification } from "./messages";
import {
	claimDelivery,
	completeDelivery,
	releaseDeliveryClaim,
} from "./submission-keys-repository";

/**
 * 알림 1건을 렌더링해 sms 큐에 넣는다. 연락처는 답변(저장소 원본)에서 읽는다.
 * 큐에는 개인정보를 암호문으로만 싣는다. 템플릿/연락처가 없으면 false.
 */
export async function enqueueNotification(
	definition: FormDefinition,
	answers: Answers,
	intent: NotificationIntent,
): Promise<boolean> {
	const sms = composeSms(
		definition,
		answers,
		intent,
		submissionLink(intent.submissionId),
	);
	if (!sms) {
		return false;
	}
	const keys = await dataKeys();
	const message: SmsMessage = {
		version: SMS_MESSAGE_VERSION,
		payload: await encryptJson(keys.encryption, { ...sms, ...intent }),
		traceId: currentRequestId(),
	};
	await queues.sms.send(message);
	return true;
}

/** sms 큐 소비: 발송 전 멱등 키를 원자적으로 선점해 동시 재전송 중복 발송을 막는다 */
export async function deliverSms(
	rawMessage: unknown,
	now: number,
): Promise<"sent" | "duplicate" | "discarded"> {
	const message = SmsMessageSchema.parse(rawMessage);
	if (
		message.version !== SMS_MESSAGE_VERSION &&
		!NotificationKindSchema.safeParse(message.kind).success
	) {
		return "discarded";
	}
	const payload = await notificationOf(message);
	const kind = NotificationKindSchema.safeParse(payload.kind);
	if (!kind.success) {
		return "discarded";
	}
	const delivered = await claimAndSend(payload, kind.data, now);
	return delivered ? "sent" : "duplicate";
}

async function notificationOf(
	message: QueuedSmsMessage,
): Promise<SmsNotification> {
	const keys = await dataKeys();
	const plaintext = await decryptJson(keys.encryption, message.payload);
	if (message.version === SMS_MESSAGE_VERSION) {
		return SmsNotificationSchema.parse(plaintext);
	}
	return {
		...SmsPayloadSchema.parse(plaintext),
		submissionId: message.submissionId,
		idempotencyKey: message.idempotencyKey,
		kind: message.kind,
	};
}

async function claimAndSend(
	message: SmsNotification,
	kind: NotificationKind,
	now: number,
): Promise<boolean> {
	const mode = smsMode();
	const deliveryId = randomId();
	const claimed = await claimDelivery({
		id: deliveryId,
		submissionId: message.submissionId,
		kind,
		idempotencyKey: message.idempotencyKey,
		status: mode === "live" ? "sent" : "logged",
		providerMessageId: null,
		createdAt: now,
	});
	if (!claimed) {
		return false;
	}
	try {
		const result = await smsSender().send(message.to, message.text);
		await completeDelivery(deliveryId, result.messageId ?? null);
	} catch (error) {
		await releaseDeliveryClaim(deliveryId).catch(() => false);
		throw error;
	}
	log.info("sms.delivered", {
		kind,
		mode,
	});
	return true;
}
