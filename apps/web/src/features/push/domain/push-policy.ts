import { paymentStateOf } from "@jwc/form-core/payment";
import type { PaymentState } from "@jwc/form-core/payment";

/**
 * 폼·응답 도메인 웹푸시 발송 대상과 알림 문구 구성 (순수 함수).
 */

/** 기기 알림을 한 번 켜거나 끌 때 함께 바꾸는 신청 수 */
export const MAX_PUSH_TARGETS = 6;

export type PushAudience = "all" | "unpaid" | "paid";

export const PUSH_AUDIENCES: Record<
	PushAudience,
	{ description: string; label: string; state: PaymentState | null }
> = {
	all: {
		label: "전체 신청자",
		description: "알림을 켠 모든 신청자 기기",
		state: null,
	},
	unpaid: {
		label: "미납자",
		description: "입금 대기 중인 신청자 기기",
		state: "unpaid",
	},
	paid: {
		label: "납입 완료",
		description: "입금이 확인된 신청자 기기",
		state: "paid",
	},
};

/** 한 폼 응답의 납입 열: 행 r의 값은 각 배열의 r번째 칸 */
export interface PaymentColumns {
	amount: readonly (number | null)[];
	ids: readonly string[];
	paid: readonly boolean[];
}

export interface PushNotificationPayload {
	body: string;
	title: string;
	url: string;
}

export function buildPaymentConfirmedPush(
	formTitle: string,
	submissionId: string,
): PushNotificationPayload {
	return {
		title: formTitle,
		body: "입금이 확인되었습니다. 신청 내역을 확인해 보세요.",
		url: `/r/${submissionId}`,
	};
}

export function buildAnnouncementPush(
	title: string,
	body: string,
	submissionId: string,
): PushNotificationPayload {
	return {
		title: title.trim(),
		body: body.trim(),
		url: `/r/${submissionId}`,
	};
}

export function filterPushTargetIds(
	columns: PaymentColumns,
	audience: PushAudience,
): string[] {
	const { state } = PUSH_AUDIENCES[audience];
	const ids: string[] = [];
	for (let row = 0; row < columns.ids.length; row += 1) {
		const id = columns.ids[row];
		const matches =
			state === null ||
			paymentStateOf(
				columns.amount[row] ?? null,
				columns.paid[row] === true,
			) === state;
		if (id !== undefined && matches) {
			ids.push(id);
		}
	}
	return ids;
}
