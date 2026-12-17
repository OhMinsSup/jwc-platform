import type { PendingPaymentPushCandidate } from "@jwc/db/push-subscriptions";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { computeAmount, owesPayment } from "@jwc/form-core/payment";
import type { StoredSubmission } from "@jwc/submission-store";

import {
	pushSubscriptionsRepo,
	submissionsRepo,
} from "../../../platform/server/db";
import { classifyError } from "../../../platform/server/errors/classify";
import { DomainError } from "../../../platform/server/errors/domain-error";
import { captureException, log } from "../../../platform/server/log";
import { webPushConfig } from "../../../platform/server/runtime";
import { publishedFormById } from "../../forms/server/definitions";
import { responseStore } from "../../forms/server/response-sheet";
import { enqueuePaymentConfirmedPush } from "./push";

/**
 * 3시간 주기 Google Sheets 납입 상태 동기화 → 입금 확인 웹푸시 자동 적재.
 * - 웹푸시 구독이 있고 미발송(payment_push_notified_at IS NULL)인 응답이 존재하는 폼만 시트를 읽는다.
 * - 콘솔 markPaid와 같은 D1 선점(claimPaymentPushNotification)을 공유해 중복 발송을 막는다.
 */

export type PaymentSyncRecord = Pick<
	StoredSubmission,
	"answers" | "id" | "paid"
>;

interface PaymentSyncForm {
	definition: FormDefinition;
	listRecords: () => Promise<readonly PaymentSyncRecord[]>;
}

export interface PaymentPushSyncDeps {
	claimPaymentPush: (submissionId: string, now: number) => Promise<boolean>;
	enqueuePaymentPush: (
		formTitle: string,
		submissionId: string,
	) => Promise<number>;
	isPushConfigured: () => boolean;
	listPendingCandidates: () => Promise<readonly PendingPaymentPushCandidate[]>;
	loadForm: (formId: string) => Promise<PaymentSyncForm | null>;
	releasePaymentPush: (
		submissionId: string,
		claimedAt: number,
	) => Promise<void>;
}

export interface PaymentPushSyncSummary {
	failedForms: number;
	formsChecked: number;
	notified: number;
}

function groupByForm(
	candidates: readonly PendingPaymentPushCandidate[],
): Map<string, Set<string>> {
	const grouped = new Map<string, Set<string>>();
	for (const item of candidates) {
		let ids = grouped.get(item.formId);
		if (!ids) {
			ids = new Set();
			grouped.set(item.formId, ids);
		}
		ids.add(item.submissionId);
	}
	return grouped;
}

async function notifyOnePaidSubmission(
	deps: PaymentPushSyncDeps,
	formTitle: string,
	submissionId: string,
	now: number,
): Promise<boolean> {
	const claimed = await deps.claimPaymentPush(submissionId, now);
	if (!claimed) {
		return false;
	}
	try {
		const queued = await deps.enqueuePaymentPush(formTitle, submissionId);
		return queued > 0;
	} catch (error) {
		await deps.releasePaymentPush(submissionId, now);
		const failure = classifyError(error);
		log.warn("push.enqueue_failed", {
			code: failure.code,
			error: failure.internalMessage,
			kind: "payment_confirmed",
		});
		return false;
	}
}

async function syncSingleForm(
	deps: PaymentPushSyncDeps,
	formId: string,
	candidateIds: ReadonlySet<string>,
	now: number,
): Promise<number> {
	const loaded = await deps.loadForm(formId);
	if (!loaded?.definition.payment) {
		return 0;
	}
	const records = await loaded.listRecords();
	let notified = 0;
	for (const record of records) {
		if (
			!candidateIds.has(record.id) ||
			!record.paid ||
			!owesPayment(computeAmount(loaded.definition, record.answers))
		) {
			continue;
		}
		// oxlint-disable-next-line no-await-in-loop -- D1 선점과 큐 적재를 건별로 안전하게 격리한다
		const sent = await notifyOnePaidSubmission(
			deps,
			loaded.definition.title,
			record.id,
			now,
		);
		if (sent) {
			notified += 1;
		}
	}
	return notified;
}

export function createPaymentPushSync(deps: PaymentPushSyncDeps) {
	return async (now: number): Promise<PaymentPushSyncSummary> => {
		if (!deps.isPushConfigured()) {
			return { failedForms: 0, formsChecked: 0, notified: 0 };
		}
		const candidates = await deps.listPendingCandidates();
		if (candidates.length === 0) {
			return { failedForms: 0, formsChecked: 0, notified: 0 };
		}
		const grouped = groupByForm(candidates);
		let notified = 0;
		let failedForms = 0;
		for (const [formId, submissionIds] of grouped) {
			try {
				// oxlint-disable-next-line no-await-in-loop -- Google Sheets API 속도 제한을 피하기 위해 폼별로 순차 동기화한다
				notified += await syncSingleForm(deps, formId, submissionIds, now);
			} catch (error) {
				failedForms += 1;
				const failure = classifyError(error);
				log.warn("push.payment_sync_failed", {
					code: failure.code,
					error: failure.internalMessage,
					formId,
				});
				captureException(failure, "cron.payment_push_sync");
			}
		}
		const summary: PaymentPushSyncSummary = {
			failedForms,
			formsChecked: grouped.size,
			notified,
		};
		log.info("push.payment_synced", { ...summary });
		return summary;
	};
}

const defaultPaymentPushSync = createPaymentPushSync({
	claimPaymentPush: submissionsRepo.claimPaymentPushNotification,
	enqueuePaymentPush: enqueuePaymentConfirmedPush,
	isPushConfigured: () => webPushConfig() !== null,
	listPendingCandidates: pushSubscriptionsRepo.listPendingPaymentPushCandidates,
	loadForm: async (formId) => {
		try {
			const { definition, sheet } = await publishedFormById(formId);
			const store = responseStore(sheet, definition);
			return {
				definition,
				listRecords: () => store.list(),
			};
		} catch (error) {
			if (error instanceof DomainError && error.code === "not_found") {
				return null;
			}
			throw error;
		}
	},
	releasePaymentPush: submissionsRepo.releasePaymentPushNotification,
});

export function syncPaymentConfirmedPushes(
	now = Date.now(),
): Promise<PaymentPushSyncSummary> {
	return defaultPaymentPushSync(now);
}
