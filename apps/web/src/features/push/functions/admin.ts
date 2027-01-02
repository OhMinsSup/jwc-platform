import { keysOf } from "@jwc/common/object";
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { pushSubscriptionsRepo } from "../../../platform/server/db";
import { domainError } from "../../../platform/server/errors/domain-error";
import { webPushConfig } from "../../../platform/server/runtime";
import { toResult } from "../../../platform/server/server-fn";
import { ID } from "../../../platform/server/validation";
import { adminOnly } from "../../admin-access/server/admin-only";
import { audited } from "../../admin-access/server/audit";
import { filterPushTargetIds, PUSH_AUDIENCES } from "../domain/push-policy";
import { readPaymentColumns } from "../server/payment-columns";
import { enqueueAnnouncementPush } from "../server/push";

/**
 * 관리자 웹푸시 요약 조회 및 수동 공지/리마인더 발송 서버 함수.
 */

const AUDIENCE = z.enum(keysOf(PUSH_AUDIENCES));

export const getFormPushSummaryFn = createServerFn({ method: "GET" })
	.middleware([adminOnly])
	.validator(z.object({ formId: ID }))
	.handler(({ data }) =>
		toResult("admin.pushSummary", async () => {
			const subscribedDevices = await pushSubscriptionsRepo.countByFormId(
				data.formId,
			);
			return {
				enabled: webPushConfig() !== null,
				subscribedDevices,
			};
		}),
	);

export const sendFormPushFn = createServerFn({ method: "POST" })
	.middleware([adminOnly])
	.validator(
		z.object({
			audience: AUDIENCE,
			body: z.string().trim().min(1).max(200),
			formId: ID,
			title: z.string().trim().min(1).max(60),
		}),
	)
	.handler(({ data, context }) =>
		toResult("admin.sendPush", () =>
			audited(
				context.admin,
				(outcome) => ({
					action: "push.sent",
					targetType: "form",
					targetId: data.formId,
					detail: {
						audience: data.audience,
						queuedCount: outcome.queuedCount,
						targetSubmissions: outcome.targetSubmissions,
					},
				}),
				async () => {
					if (!webPushConfig()) {
						throw domainError(
							"conflict",
							"웹푸시 VAPID 키가 설정되지 않았습니다",
						);
					}
					const targetIds = filterPushTargetIds(
						await readPaymentColumns(data.formId),
						data.audience,
					);
					const queuedCount = await enqueueAnnouncementPush(
						{ formId: data.formId, submissionIds: targetIds },
						data.title,
						data.body,
					);
					return {
						queuedCount,
						targetSubmissions: targetIds.length,
					};
				},
			),
		),
	);
