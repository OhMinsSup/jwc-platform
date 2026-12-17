import { setTimeout as wait } from "node:timers/promises";

import { submissionsRepo } from "../../../platform/server/db";
import { dataKeys } from "../../../platform/server/runtime";
import { publishedFormBySlug } from "../../forms/server/definitions";
import { responseStore } from "../../forms/server/response-sheet";
import { enqueueNotification } from "./notify";
import { createSubmitter } from "./submit-runner";
import type { SubmitResult } from "./submit-runner";

const defaultSubmit = createSubmitter({
	acquireWriteLock: submissionsRepo.acquireWriteLock,
	claimKey: submissionsRepo.claimKey,
	clock: () => Date.now(),
	dataKeys,
	enqueueNotification,
	loadForm: async (slug) => {
		const { form, definition, sheet } = await publishedFormBySlug(slug);
		return { form, definition, store: responseStore(sheet, definition) };
	},
	markStored: submissionsRepo.markStored,
	releaseWriteLock: submissionsRepo.releaseWriteLock,
	sleep: async (ms) => {
		await wait(ms);
	},
});

export function submitAnswers(
	slug: string,
	raw: Record<string, unknown>,
	now: number,
	editId?: string,
): Promise<SubmitResult> {
	return defaultSubmit(slug, raw, now, editId);
}
