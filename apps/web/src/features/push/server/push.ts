import { queues } from "void/queues";

import {
	pushSubscriptionsRepo,
	submissionsRepo,
} from "../../../platform/server/db";
import {
	dataKeys,
	pushMode,
	webPushConfig,
	webPushSender,
} from "../../../platform/server/runtime";
import { createPaymentNotice } from "./payment-notice";
import { createPushService } from "./push-service";
import type { RegisterDevicePushInput } from "./push-service";

const defaultPushService = createPushService({
	dataKeys,
	enqueueBatch: async (messages) => {
		await queues.push.sendBatch(messages.map((body) => ({ body })));
	},
	findSubmissionKey: submissionsRepo.findKey,
	isPushConfigured: () => webPushConfig() !== null,
	pushMode,
	pushRepo: pushSubscriptionsRepo,
	pushSender: webPushSender,
});

export function registerDevicePush(input: RegisterDevicePushInput) {
	return defaultPushService.registerDeviceSubscription(input);
}

export function unregisterDevicePush(submissionId: string, deviceId: string) {
	return defaultPushService.unregisterDeviceSubscription(
		submissionId,
		deviceId,
	);
}

export function getDevicePushStatus(submissionId: string, deviceId: string) {
	return defaultPushService.getDeviceStatus(submissionId, deviceId);
}

export function enqueueAnnouncementPush(
	target: { formId: string; submissionIds: readonly string[] },
	title: string,
	body: string,
) {
	return defaultPushService.enqueueAnnouncement(target, title, body);
}

const paymentNotice = createPaymentNotice({
	claim: submissionsRepo.claimPaymentPushNotification,
	enqueue: (formTitle, submissionId) =>
		defaultPushService.enqueuePaymentConfirmed(formTitle, submissionId),
	release: submissionsRepo.releasePaymentPushNotification,
});

/** 입금 확인 알림을 응답마다 한 번만 적재한다. 실패는 기록만 하고 던지지 않는다 */
export function enqueuePaymentConfirmedPushBestEffort(
	formTitle: string,
	submissionId: string,
	now = Date.now(),
): Promise<boolean> {
	return paymentNotice(formTitle, submissionId, now);
}

export function deliverQueuedPush(rawMessage: unknown) {
	return defaultPushService.deliverQueuedPush(rawMessage);
}
