import { queryOptions } from "@tanstack/react-query";

import { getFormPushSummaryFn } from "./functions/admin";
import { getDevicePushStatusFn } from "./functions/public";

export const pushQueryKeys = {
	all: ["push"] as const,
	deviceStatus: (submissionId: string, deviceId: string) =>
		[...pushQueryKeys.all, "device", submissionId, deviceId] as const,
	formSummary: (formId: string) =>
		[...pushQueryKeys.all, "form-summary", formId] as const,
};

export function devicePushStatusQueryOptions(
	submissionId: string,
	deviceId: string,
) {
	return queryOptions({
		queryKey: pushQueryKeys.deviceStatus(submissionId, deviceId),
		queryFn: () => getDevicePushStatusFn({ data: { deviceId, submissionId } }),
	});
}

export function formPushSummaryQueryOptions(formId: string) {
	return queryOptions({
		queryKey: pushQueryKeys.formSummary(formId),
		queryFn: () => getFormPushSummaryFn({ data: { formId } }),
	});
}
