import { PAID_FILTERS } from "../../submissions/domain/submission-table";
import type { SubmissionTable } from "../../submissions/domain/submission-table";

/**
 * 폼·응답 도메인 웹푸시 발송 대상과 알림 문구 구성 (순수 함수).
 */

export const PUSH_AUDIENCES = {
	all: { label: "전체 신청자", description: "알림을 켠 모든 신청자 기기" },
	unpaid: { label: "미납자", description: "입금 대기 중인 신청자 기기" },
	paid: { label: "납입 완료", description: "입금이 확인된 신청자 기기" },
} as const;

export type PushAudience = keyof typeof PUSH_AUDIENCES;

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
	table: SubmissionTable,
	audience: PushAudience,
): string[] {
	const { test } = PAID_FILTERS[audience];
	const ids: string[] = [];
	for (let row = 0; row < table.ids.length; row += 1) {
		const id = table.ids[row];
		if (id !== undefined && test(table, row)) {
			ids.push(id);
		}
	}
	return ids;
}
