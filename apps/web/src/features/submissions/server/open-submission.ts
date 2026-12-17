import { isStoredKey } from "@jwc/db/submissions";
import type { SubmissionKeyRow } from "@jwc/db/submissions";
import type { StoredSubmission } from "@jwc/submission-store";

import { submissionsRepo } from "../../../platform/server/db";
import { openFormResponses } from "../../forms/server/form-responses";
import type { FormResponses } from "../../forms/server/form-responses";

export interface OpenedSubmission extends FormResponses {
	key: SubmissionKeyRow & { storedAt: number };
	/** 시트에서 행이 지워졌으면 null */
	record: StoredSubmission | null;
}

/** 응답 id로 D1 키 · 발행된 폼 · 저장소 레코드를 함께 연다. 저장된 키가 없으면 null */
export async function openSubmission(
	id: string,
): Promise<OpenedSubmission | null> {
	const key = await submissionsRepo.findKey(id);
	if (!isStoredKey(key)) {
		return null;
	}
	const responses = await openFormResponses(key.formId);
	return { ...responses, key, record: await responses.store.get(id) };
}
