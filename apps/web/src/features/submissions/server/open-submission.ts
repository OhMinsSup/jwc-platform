import type { SubmissionKeyRow } from "@jwc/db/submissions";
import type { StoredSubmission } from "@jwc/submission-store";

import { submissionsRepo } from "../../../platform/server/db";
import { parsePublishedRow } from "../../forms/server/definitions";
import type { FormResponses } from "../../forms/server/form-responses";
import { responseStore } from "../../forms/server/response-sheet";

export interface OpenedSubmission extends FormResponses {
	key: SubmissionKeyRow & { storedAt: number };
	/** 시트에서 행이 지워졌으면 null */
	record: StoredSubmission | null;
}

/** 응답 id로 D1 키·발행된 폼을 단일 JOIN으로 읽고 저장소 레코드를 연다. 저장된 키가 없으면 null */
export async function openSubmission(
	id: string,
): Promise<OpenedSubmission | null> {
	const row = await submissionsRepo.findStoredSubmissionWithForm(id);
	if (!row) {
		return null;
	}
	const published = parsePublishedRow(row);
	const store = responseStore(published.sheet, published.definition);
	return { ...published, key: row.key, record: await store.get(id), store };
}
