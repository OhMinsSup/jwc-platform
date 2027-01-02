import { WebPushSubscriptionSchema } from "@jwc/web-push/subscription";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { limitClient } from "../../../platform/server/security/client-limit";
import { toResult } from "../../../platform/server/server-fn";
import { ID } from "../../../platform/server/validation";
import { MAX_PUSH_TARGETS } from "../domain/push-policy";
import {
	getDevicePushStatus,
	registerDevicePush,
	unregisterDevicePush,
} from "../server/push";

/**
 * 신청자 기기 웹푸시 구독/해지/조회 서버 함수.
 * 별도 로그인 없이 submissionId(/r/$id 권한 토큰) + 익명 deviceId로만 동작한다.
 */

const DEVICE_ID = z
	.string()
	.trim()
	.min(8)
	.max(64)
	.regex(/^[A-Za-z0-9_-]+$/u);

/** 지금 보는 신청이 첫째, 나머지는 이 기기의 최근 신청들 */
const SUBMISSION_IDS = z.array(ID).min(1).max(MAX_PUSH_TARGETS);

export const getDevicePushStatusFn = createServerFn({ method: "GET" })
	.validator(z.object({ deviceId: DEVICE_ID, submissionId: ID }))
	.handler(({ data }) =>
		toResult("public.pushStatus", async () => {
			await limitClient("submission_view");
			return await getDevicePushStatus(data.submissionId, data.deviceId);
		}),
	);

export const subscribeDevicePushFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			deviceId: DEVICE_ID,
			submissionIds: SUBMISSION_IDS,
			subscription: WebPushSubscriptionSchema,
		}),
	)
	.handler(({ data }) =>
		toResult("public.pushSubscribe", async () => {
			await limitClient("push_subscribe");
			return await registerDevicePush({
				deviceId: data.deviceId,
				now: Date.now(),
				submissionIds: data.submissionIds,
				subscription: data.subscription,
			});
		}),
	);

export const unsubscribeDevicePushFn = createServerFn({ method: "POST" })
	.validator(z.object({ deviceId: DEVICE_ID, submissionIds: SUBMISSION_IDS }))
	.handler(({ data }) =>
		toResult("public.pushUnsubscribe", async () => {
			await limitClient("push_subscribe");
			return await unregisterDevicePush(data.deviceId, data.submissionIds);
		}),
	);
