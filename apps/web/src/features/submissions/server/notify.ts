import type { Answers } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { queues } from "void/queues";

import { submissionsRepo } from "../../../platform/server/db";
import {
	dataKeys,
	smsMode,
	smsSender,
	submissionLink,
} from "../../../platform/server/runtime";
import type { NotificationIntent } from "../domain/submission-plan";
import { createSmsDelivery } from "./sms-delivery";

const defaultDelivery = createSmsDelivery({
	claimDelivery: submissionsRepo.claimDelivery,
	completeDelivery: submissionsRepo.completeDelivery,
	dataKeys,
	enqueue: async (message) => {
		await queues.sms.send(message);
	},
	releaseDeliveryClaim: submissionsRepo.releaseDeliveryClaim,
	smsMode,
	smsSender,
	submissionLink,
});

export function enqueueNotification(
	definition: FormDefinition,
	answers: Answers,
	intent: NotificationIntent,
): Promise<boolean> {
	return defaultDelivery.enqueueNotification(definition, answers, intent);
}

export function deliverSms(
	rawMessage: unknown,
	now: number,
): Promise<"sent" | "duplicate" | "discarded"> {
	return defaultDelivery.deliverSms(rawMessage, now);
}
