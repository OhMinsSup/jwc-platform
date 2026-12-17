import { isStoredKey } from "@jwc/db/submissions";
import { isAcceptingResponses } from "@jwc/form-core/definition/acceptance";

import {
	pushSubscriptionsRepo,
	submissionsRepo,
} from "../../../platform/server/db";
import { domainError } from "../../../platform/server/errors/domain-error";
import { publishedFormById } from "../../forms/server/definitions";
import { responseStore } from "../../forms/server/response-sheet";
import { splitEditDraft } from "../domain/edit-lock";
import type { EditDraft } from "../domain/edit-lock";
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

/** 링크 id로 D1 키 · 발행된 폼 · 저장소 레코드를 함께 읽는다. 하나라도 없으면 not_found */
async function loadStoredSubmission(id: string) {
	const key = await submissionsRepo.findKey(id);
	if (!isStoredKey(key)) {
		throw domainError("not_found", NOT_FOUND_MESSAGE);
	}
	const { definition, form, sheet } = await publishedFormById(key.formId);
	const record = await responseStore(sheet, definition).get(id);
	if (!record) {
		throw domainError("not_found", NOT_FOUND_MESSAGE);
	}
	const accepting = isAcceptingResponses(definition, form.status, Date.now());
	return { accepting, definition, form, key, record };
}

/** 신청 확인 화면: 답변과 납입 여부는 저장소(원본)에서, 제출 시각은 D1 키에서 읽는다. 전화번호는 마스킹. */
export async function loadSubmissionView(id: string): Promise<SubmissionView> {
	const { accepting, definition, form, key, record } =
		await loadStoredSubmission(id);
	if (record.paid && key.paymentPushNotifiedAt === null) {
		await suppressStalePaymentPush(id);
	}
	return buildSubmissionView({
		accepting,
		definition,
		answers: record.answers,
		paid: record.paid,
		createdAt: key.createdAt,
		slug: form.slug,
	});
}

/**
 * 수정하기: 저장된 답을 신청서 초안으로 돌려준다. 식별·전화번호 질문은 원본 대신 가린 값만 준다
 * (다시 낼 때 서버가 저장된 값을 쓴다). 접수 중일 때만 연다.
 */
export async function loadSubmissionEditDraft(
	id: string,
): Promise<EditDraft & { slug: string }> {
	const { accepting, definition, form, record } =
		await loadStoredSubmission(id);
	if (!accepting) {
		throw domainError("form_closed");
	}
	return { ...splitEditDraft(definition, record.answers), slug: form.slug };
}
