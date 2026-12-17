import { isStoredKey } from "@jwc/db/submissions";

import {
	pushSubscriptionsRepo,
	submissionsRepo,
} from "../../../platform/server/db";
import { domainError } from "../../../platform/server/errors/domain-error";
import { publishedFormById } from "../../forms/server/definitions";
import { responseStore } from "../../forms/server/response-sheet";
import { buildSubmissionView } from "../domain/submission-view";
import type { SubmissionView } from "../domain/submission-view";

const NOT_FOUND_MESSAGE = "신청 내역을 찾을 수 없습니다";

async function suppressStalePaymentPush(id: string): Promise<void> {
	try {
		const subs = await pushSubscriptionsRepo.listBySubmissionId(id);
		if (subs.length === 0) {
			await submissionsRepo.claimPaymentPushNotification(id, Date.now());
		}
	} catch {
		// 신청 내역 조회 자체는 보조 상태 기록 실패로 막지 않는다
	}
}

/** 신청 확인 화면: 답변과 납입 여부는 저장소(원본)에서, 제출 시각은 D1 키에서 읽는다. 전화번호는 마스킹. */
export async function loadSubmissionView(id: string): Promise<SubmissionView> {
	const key = await submissionsRepo.findKey(id);
	if (!isStoredKey(key)) {
		throw domainError("not_found", NOT_FOUND_MESSAGE);
	}
	const { definition, sheet } = await publishedFormById(key.formId);
	const record = await responseStore(sheet, definition).get(id);
	if (!record) {
		throw domainError("not_found", NOT_FOUND_MESSAGE);
	}
	if (record.paid && key.paymentPushNotifiedAt === null) {
		await suppressStalePaymentPush(id);
	}
	return buildSubmissionView({
		definition,
		answers: record.answers,
		paid: record.paid,
		createdAt: key.createdAt,
	});
}
