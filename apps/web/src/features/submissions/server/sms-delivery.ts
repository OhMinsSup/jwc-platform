import { decryptJson, encryptJson } from "@jwc/common/crypto";
import type { DataKeys } from "@jwc/common/crypto";
import { randomId } from "@jwc/common/encoding";
import type { Answers } from "@jwc/form-core/answers/value";
import { NotificationKindSchema } from "@jwc/form-core/definition/definition";
import type {
	FormDefinition,
	NotificationKind,
} from "@jwc/form-core/definition/definition";
import { currentRequestId } from "@jwc/observability/scope";
import type { SmsSender } from "@jwc/sms/sender";

import { classifyError } from "../../../platform/server/errors/classify";
import { log } from "../../../platform/server/log";
import { composeSms } from "../domain/submission-plan";
import type { NotificationIntent } from "../domain/submission-plan";
import {
	SMS_MESSAGE_VERSION,
	SmsMessageSchema,
	SmsNotificationSchema,
	SmsPayloadSchema,
} from "./messages";
import type { QueuedSmsMessage, SmsMessage, SmsNotification } from "./messages";

interface DeliveryClaimRow {
	createdAt: number;
	id: string;
	idempotencyKey: string;
	kind: NotificationKind;
	providerMessageId: string | null;
	status: "sent" | "logged";
	submissionId: string;
}

/** 내부 테스트 seam: 프로덕션은 notify.ts가 연결하고, 테스트는 어댑터를 직접 주입한다 */
export interface SmsDeliveryDeps {
	claimDelivery: (row: DeliveryClaimRow) => Promise<boolean>;
	completeDelivery: (
		id: string,
		providerMessageId: string | null,
	) => Promise<void>;
	dataKeys: () => Promise<DataKeys>;
	enqueue: (message: SmsMessage) => Promise<void>;
	releaseDeliveryClaim: (id: string) => Promise<void>;
	smsMode: () => "live" | "log";
	smsSender: () => SmsSender;
	submissionLink: (submissionId: string) => string;
}

async function notificationOf(
	deps: Pick<SmsDeliveryDeps, "dataKeys">,
	message: QueuedSmsMessage,
): Promise<SmsNotification> {
	const keys = await deps.dataKeys();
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

interface DeliveryContext {
	kind: NotificationKind;
	now: number;
	traceId: string | undefined;
}

async function claimAndSend(
	deps: SmsDeliveryDeps,
	message: SmsNotification,
	{ kind, now, traceId }: DeliveryContext,
): Promise<boolean> {
	const mode = deps.smsMode();
	const deliveryId = randomId();
	const claimed = await deps.claimDelivery({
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
	let result: { messageId: string };
	try {
		result = await deps.smsSender().send(message.to, message.text, {
			idempotencyKey: message.idempotencyKey,
			requestId: traceId,
		});
	} catch (error) {
		// 외부 발송 전/중 실패만 선점 행을 해제해 다음 재시도가 보낼 수 있게 한다
		await deps.releaseDeliveryClaim(deliveryId).catch(() => false);
		throw error;
	}
	// 외부 발송 성공 후 기록 갱신 실패는 선점 행을 지우지 않는다 (재시도 중복 발송 방지)
	try {
		await deps.completeDelivery(deliveryId, result.messageId ?? null);
	} catch (error) {
		const failure = classifyError(error);
		log.warn("sms.receipt_record_failed", {
			kind,
			error: failure.internalMessage,
		});
	}
	log.info("sms.delivered", { kind, mode });
	return true;
}

export function createSmsDelivery(deps: SmsDeliveryDeps) {
	return {
		/**
		 * 알림 1건을 렌더링해 sms 큐에 넣는다. 연락처는 답변(저장소 원본)에서 읽는다.
		 * 큐에는 개인정보를 암호문으로만 싣는다. 템플릿/연락처가 없으면 false.
		 */
		async enqueueNotification(
			definition: FormDefinition,
			answers: Answers,
			intent: NotificationIntent,
		): Promise<boolean> {
			const sms = composeSms(
				definition,
				answers,
				intent,
				deps.submissionLink(intent.submissionId),
			);
			if (!sms) {
				return false;
			}
			const keys = await deps.dataKeys();
			const message: SmsMessage = {
				version: SMS_MESSAGE_VERSION,
				payload: await encryptJson(keys.encryption, { ...sms, ...intent }),
				traceId: currentRequestId(),
			};
			await deps.enqueue(message);
			return true;
		},

		/** sms 큐 소비: 발송 전 멱등 키를 원자적으로 선점해 동시 재전송 중복 발송을 막는다 */
		async deliverSms(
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
			const payload = await notificationOf(deps, message);
			const kind = NotificationKindSchema.safeParse(payload.kind);
			if (!kind.success) {
				return "discarded";
			}
			const delivered = await claimAndSend(deps, payload, {
				kind: kind.data,
				now,
				traceId: message.traceId,
			});
			return delivered ? "sent" : "duplicate";
		},
	};
}
