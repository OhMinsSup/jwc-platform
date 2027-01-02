import { decryptJson, encryptJson, hmacHex } from "@jwc/common/crypto";
import type { DataKeys } from "@jwc/common/crypto";
import { randomId } from "@jwc/common/encoding";
import type {
	PushSubscriptionRow,
	PushSubscriptionsRepository,
} from "@jwc/db/push-subscriptions";
import { currentRequestId } from "@jwc/observability/scope";
import type { PushSender } from "@jwc/web-push/sender";
import {
	verifyPushSubscription,
	WebPushSubscriptionSchema,
} from "@jwc/web-push/subscription";
import type { WebPushSubscription } from "@jwc/web-push/subscription";

import { domainError } from "../../../platform/server/errors/domain-error";
import { log } from "../../../platform/server/log";
import {
	buildAnnouncementPush,
	buildPaymentConfirmedPush,
} from "../domain/push-policy";
import type { PushNotificationPayload } from "../domain/push-policy";
import {
	DecryptedPushPayloadSchema,
	PUSH_MESSAGE_VERSION,
	PushQueueMessageSchema,
} from "./messages";
import type { PushKind, PushQueueMessage } from "./messages";

const QUEUE_BATCH_LIMIT = 100;

export interface PushServiceDeps {
	dataKeys: () => Promise<DataKeys>;
	enqueueBatch: (messages: readonly PushQueueMessage[]) => Promise<void>;
	findSubmissionKey: (
		id: string,
	) => Promise<{ id: string; storedAt: number | null } | undefined>;
	isPushConfigured: () => boolean;
	pushMode: () => "live" | "log";
	pushRepo: PushSubscriptionsRepository;
	pushSender: () => PushSender;
}

export interface RegisterDevicePushInput {
	deviceId: string;
	now: number;
	/** 지금 보는 신청이 첫째 */
	submissionIds: readonly string[];
	subscription: WebPushSubscription;
}

async function assertValidSubscription(
	subscription: WebPushSubscription,
): Promise<void> {
	const checked = await verifyPushSubscription(subscription);
	if (!checked.ok) {
		throw domainError(
			"invalid_input",
			checked.reason === "endpoint"
				? "지원하지 않는 웹푸시 주소입니다"
				: "웹푸시 암호화 키 형식이 올바르지 않습니다",
		);
	}
}

async function enqueueNotifications(
	deps: PushServiceDeps,
	rows: readonly PushSubscriptionRow[],
	kind: PushKind,
	payloadFor: (row: PushSubscriptionRow) => PushNotificationPayload,
): Promise<number> {
	if (!deps.isPushConfigured() || rows.length === 0) {
		return 0;
	}
	const keys = await deps.dataKeys();
	const traceId = currentRequestId();
	for (let i = 0; i < rows.length; i += QUEUE_BATCH_LIMIT) {
		const chunk = rows.slice(i, i + QUEUE_BATCH_LIMIT);
		// oxlint-disable-next-line no-await-in-loop -- 배치(100건) 단위로 암호화·적재해 워커 메모리 점유를 제한한다
		const messages = await Promise.all(
			chunk.map(async (row) => ({
				version: PUSH_MESSAGE_VERSION,
				kind,
				subscriptionId: row.id,
				payload: await encryptJson(keys.encryption, payloadFor(row)),
				traceId,
			})),
		);
		// oxlint-disable-next-line no-await-in-loop -- Cloudflare Queues sendBatch 상한(100건)에 맞춰 순차 전송한다
		await deps.enqueueBatch(messages);
	}
	log.info("push.enqueued", { count: rows.length, kind });
	return rows.length;
}

/** 저장된 신청만 남긴다. 지금 보는 신청(첫째)이 없으면 등록하지 않는다 */
async function storedSubmissionIds(
	deps: Pick<PushServiceDeps, "findSubmissionKey">,
	submissionIds: readonly string[],
): Promise<string[]> {
	const keys = await Promise.all(
		submissionIds.map((id) => deps.findSubmissionKey(id)),
	);
	const stored = keys.flatMap((key) =>
		key && key.storedAt !== null ? [key.id] : [],
	);
	if (stored.length === 0 || stored[0] !== submissionIds[0]) {
		throw domainError("not_found", "신청 내역을 찾을 수 없습니다");
	}
	return stored;
}

async function registerDevice(
	deps: PushServiceDeps,
	input: RegisterDevicePushInput,
): Promise<{ registered: number }> {
	if (!deps.isPushConfigured()) {
		throw domainError("conflict", "웹푸시 알림이 설정되지 않았습니다");
	}
	const { deviceId, now, subscription } = input;
	const stored = await storedSubmissionIds(deps, input.submissionIds);
	await assertValidSubscription(subscription);
	const keys = await deps.dataKeys();
	const [endpointHash, encryptedSubscription] = await Promise.all([
		hmacHex(keys.identity, `push:${subscription.endpoint}`),
		encryptJson(keys.encryption, subscription),
	]);
	await Promise.all(
		stored.map((submissionId) =>
			deps.pushRepo.upsertSubscription({
				id: randomId(),
				submissionId,
				deviceId,
				endpointHash,
				encryptedSubscription,
				createdAt: now,
				updatedAt: now,
			}),
		),
	);
	log.info("push.subscribed", { count: stored.length });
	return { registered: stored.length };
}

async function deliverQueuedPush(
	deps: PushServiceDeps,
	rawMessage: unknown,
): Promise<"sent" | "expired" | "missing"> {
	const message = PushQueueMessageSchema.parse(rawMessage);
	const row = await deps.pushRepo.findById(message.subscriptionId);
	if (!row) {
		return "missing";
	}
	const keys = await deps.dataKeys();
	const [rawSub, rawPayload] = await Promise.all([
		decryptJson(keys.encryption, row.encryptedSubscription),
		decryptJson(keys.encryption, message.payload),
	]);
	const subscription = WebPushSubscriptionSchema.parse(rawSub);
	const payload = DecryptedPushPayloadSchema.parse(rawPayload);
	const outcome = await deps.pushSender().send(subscription, payload);
	if (outcome === "gone") {
		await deps.pushRepo.deleteById(row.id);
		log.info("push.expired_removed", { kind: message.kind });
		return "expired";
	}
	log.info("push.delivered", { kind: message.kind, mode: deps.pushMode() });
	return "sent";
}

async function unregisterDevice(
	deps: PushServiceDeps,
	deviceId: string,
	submissionIds: readonly string[],
): Promise<{ remainingForDevice: number }> {
	const count = await deps.pushRepo.deleteForDevice(deviceId, submissionIds);
	const remainingForDevice = await deps.pushRepo.countByDeviceId(deviceId);
	log.info("push.unsubscribed", { count });
	return { remainingForDevice };
}

async function getDeviceStatus(
	deps: PushServiceDeps,
	submissionId: string,
	deviceId: string,
): Promise<{ subscribed: boolean }> {
	const key = await deps.findSubmissionKey(submissionId);
	if (!key || key.storedAt === null) {
		throw domainError("not_found", "신청 내역을 찾을 수 없습니다");
	}
	const subscribed = await deps.pushRepo.existsForDevice(
		submissionId,
		deviceId,
	);
	return { subscribed };
}

export function createPushService(deps: PushServiceDeps) {
	return {
		registerDevice: (input: RegisterDevicePushInput) =>
			registerDevice(deps, input),
		unregisterDevice: (deviceId: string, submissionIds: readonly string[]) =>
			unregisterDevice(deps, deviceId, submissionIds),
		getDeviceStatus: (submissionId: string, deviceId: string) =>
			getDeviceStatus(deps, submissionId, deviceId),
		enqueuePaymentConfirmed: async (
			formTitle: string,
			submissionId: string,
		): Promise<number> => {
			const rows = await deps.pushRepo.listBySubmissionId(submissionId);
			return await enqueueNotifications(
				deps,
				rows,
				"payment_confirmed",
				(row) => buildPaymentConfirmedPush(formTitle, row.submissionId),
			);
		},
		enqueueAnnouncement: async (
			target: { formId: string; submissionIds: readonly string[] },
			title: string,
			body: string,
		): Promise<number> => {
			const targets = new Set(target.submissionIds);
			const rows = await deps.pushRepo.listByFormId(target.formId);
			return await enqueueNotifications(
				deps,
				rows.filter(({ submissionId }) => targets.has(submissionId)),
				"announcement",
				(row) => buildAnnouncementPush(title, body, row.submissionId),
			);
		},
		deliverQueuedPush: (rawMessage: unknown) =>
			deliverQueuedPush(deps, rawMessage),
	};
}
