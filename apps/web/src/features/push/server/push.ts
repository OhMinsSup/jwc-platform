import { queues } from "void/queues";

import {
	pushSubscriptionsRepo,
	submissionsRepo,
} from "../../../platform/server/db";
import { classifyError } from "../../../platform/server/errors/classify";
import { log } from "../../../platform/server/log";
import {
	dataKeys,
	pushMode,
	webPushConfig,
	webPushSender,
} from "../../../platform/server/runtime";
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
	submissionIds: readonly string[],
	title: string,
	body: string,
) {
	return defaultPushService.enqueueAnnouncement(submissionIds, title, body);
}

export function enqueuePaymentConfirmedPush(
	formTitle: string,
	submissionId: string,
) {
	return defaultPushService.enqueuePaymentConfirmed(formTitle, submissionId);
}

export async function enqueuePaymentConfirmedPushBestEffort(
	formTitle: string,
	submissionId: string,
	now = Date.now(),
): Promise<void> {
	const claimed = await submissionsRepo.claimPaymentPushNotification(
		submissionId,
		now,
	);
	if (!claimed) {
		return;
	}
	try {
		await defaultPushService.enqueuePaymentConfirmed(formTitle, submissionId);
	} catch (error) {
		await submissionsRepo.releasePaymentPushNotification(submissionId, now);
		const failure = classifyError(error);
		log.warn("push.enqueue_failed", {
			code: failure.code,
			error: failure.internalMessage,
			kind: "payment_confirmed",
		});
	}
}

export function deliverQueuedPush(rawMessage: unknown) {
	return defaultPushService.deliverQueuedPush(rawMessage);
}
