import type { BoundSubmissionStore } from "@jwc/submission-store/bound";

import {
	allPublishedForms,
	publishedFormById,
	publishedFormBySlug,
} from "./definitions";
import type { PublishedForm } from "./definitions";
import { responseStore } from "./response-sheet";

/** 발행된 폼과 그 응답 시트에 묶인 저장소 */
export interface FormResponses extends PublishedForm {
	store: BoundSubmissionStore;
}

function open(published: PublishedForm): FormResponses {
	return {
		...published,
		store: responseStore(published.sheet, published.definition),
	};
}

export async function openFormResponses(
	formId: string,
): Promise<FormResponses> {
	return open(await publishedFormById(formId));
}

export async function openFormResponsesBySlug(
	slug: string,
): Promise<FormResponses> {
	return open(await publishedFormBySlug(slug));
}

/** 발행된 모든 폼. 손상된 정의는 건너뛴다 */
export async function openAllFormResponses(): Promise<FormResponses[]> {
	const published = await allPublishedForms();
	return published.map(open);
}
