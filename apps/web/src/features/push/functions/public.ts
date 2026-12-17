import { clientIpOf } from "@jwc/security/rate-limit";
import { WebPushSubscriptionSchema } from "@jwc/web-push/subscription";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { z } from "zod";

import { enforceRateLimit } from "../../../platform/server/security/rate-limit";
import { toResult } from "../../../platform/server/server-fn";
import { ID } from "../../../platform/server/validation";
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

export const getDevicePushStatusFn = createServerFn({ method: "GET" })
	.validator(z.object({ deviceId: DEVICE_ID, submissionId: ID }))
	.handler(({ data }) =>
		toResult("public.pushStatus", async () => {
			await enforceRateLimit(
				"submission_view",
				clientIpOf(getRequestHeaders()),
				Date.now(),
			);
			return await getDevicePushStatus(data.submissionId, data.deviceId);
		}),
	);

export const subscribeDevicePushFn = createServerFn({ method: "POST" })
	.validator(
		z.object({
			deviceId: DEVICE_ID,
			submissionId: ID,
			subscription: WebPushSubscriptionSchema,
		}),
	)
	.handler(({ data }) =>
		toResult("public.pushSubscribe", async () => {
			const now = Date.now();
			await enforceRateLimit(
				"push_subscribe",
				clientIpOf(getRequestHeaders()),
				now,
			);
			return await registerDevicePush({
				deviceId: data.deviceId,
				now,
				submissionId: data.submissionId,
				subscription: data.subscription,
			});
		}),
	);

export const unsubscribeDevicePushFn = createServerFn({ method: "POST" })
	.validator(z.object({ deviceId: DEVICE_ID, submissionId: ID }))
	.handler(({ data }) =>
		toResult("public.pushUnsubscribe", async () => {
			await enforceRateLimit(
				"push_subscribe",
				clientIpOf(getRequestHeaders()),
				Date.now(),
			);
			return await unregisterDevicePush(data.submissionId, data.deviceId);
		}),
	);
