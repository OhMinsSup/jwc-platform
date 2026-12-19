import { queryOptions } from "@tanstack/react-query";

import { getSubmissionViewFn, listSubmissionsFn } from "./functions";

export const submissionQueryKeys = {
	all: ["submissions"] as const,
	view: (id: string) => [...submissionQueryKeys.all, "view", id] as const,
	list: (formId: string) =>
		[...submissionQueryKeys.all, "list", formId] as const,
};

const SUBMISSION_VIEW_STALE_MS = 5000;

export function submissionViewQueryOptions(id: string) {
	return queryOptions({
		queryKey: submissionQueryKeys.view(id),
		queryFn: () => getSubmissionViewFn({ data: { id } }),
		staleTime: SUBMISSION_VIEW_STALE_MS,
	});
}

export function submissionsListQueryOptions(formId: string) {
	return queryOptions({
		queryKey: submissionQueryKeys.list(formId),
		queryFn: () => listSubmissionsFn({ data: { formId } }),
	});
}
