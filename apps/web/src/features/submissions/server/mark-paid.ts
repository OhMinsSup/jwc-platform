import { isStoredKey } from "@jwc/db/submissions";
import { computeAmount, owesPayment } from "@jwc/form-core/payment";
import { SubmissionStoreError } from "@jwc/submission-store";

import { submissionsRepo } from "../../../platform/server/db";
import { domainError } from "../../../platform/server/errors/domain-error";
import { log } from "../../../platform/server/log";
import { publishedFormById } from "../../forms/server/definitions";
import { responseStore } from "../../forms/server/response-sheet";
import { enqueuePaymentConfirmedPushBestEffort } from "../../push/server/push";

const SHEET_ROW_MISSING_MESSAGE =
	"시트에서 응답 행을 찾을 수 없습니다 (행이 삭제되었을 수 있습니다)";

/** 관리자 화면에서 납입 상태 변경 → 저장소(원본)의 납입 여부를 바로 바꾼다 */
export async function markPaid(
	submissionId: string,
	paid: boolean,
): Promise<void> {
	const key = await submissionsRepo.findKey(submissionId);
	if (!isStoredKey(key)) {
		throw domainError("not_found", "응답을 찾을 수 없습니다");
	}
	const { definition, sheet } = await publishedFormById(key.formId);
	const store = responseStore(sheet, definition);
	const record = await store.get(submissionId);
	if (!record) {
		throw domainError("not_found", SHEET_ROW_MISSING_MESSAGE);
	}
	if (!owesPayment(computeAmount(definition, record.answers))) {
		throw domainError(
			"invalid_input",
			"회비 면제 대상 응답은 납입 상태를 바꿀 수 없습니다",
		);
	}
	try {
		await store.setPaid(submissionId, paid);
	} catch (error) {
		if (
			error instanceof SubmissionStoreError &&
			error.failure === "not_found"
		) {
			throw domainError("not_found", SHEET_ROW_MISSING_MESSAGE, {
				cause: error,
			});
		}
		throw error;
	}
	log.info("submission.paid_changed", { paid });
	if (paid && !record.paid) {
		await enqueuePaymentConfirmedPushBestEffort(definition.title, submissionId);
	}
}
