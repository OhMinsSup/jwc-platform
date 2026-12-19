import { queryOptions } from "@tanstack/react-query";

import {
	getDraftPreviewFn,
	getFormEditorFn,
	getFormSummaryFn,
	getSheetSettingsFn,
	listFormsFn,
} from "./functions/admin";
import { getPublicFormFn, listOpenFormsFn } from "./functions/public";
import { getDraftUpgradeStatusFn } from "./functions/sheet-migration";

export const formQueryKeys = {
	all: ["forms"] as const,
	openList: () => [...formQueryKeys.all, "open"] as const,
	publicForm: (slug: string) => [...formQueryKeys.all, "public", slug] as const,
	adminList: () => [...formQueryKeys.all, "admin", "list"] as const,
	detail: (formId: string) =>
		[...formQueryKeys.all, "admin", "detail", formId] as const,
	summary: (formId: string) =>
		[...formQueryKeys.detail(formId), "summary"] as const,
	editor: (formId: string) =>
		[...formQueryKeys.detail(formId), "editor"] as const,
	preview: (formId: string) =>
		[...formQueryKeys.detail(formId), "preview"] as const,
	sheetSettings: (formId: string) =>
		[...formQueryKeys.detail(formId), "sheet-settings"] as const,
	draftUpgrade: (formId: string) =>
		[...formQueryKeys.detail(formId), "draft-upgrade"] as const,
};

const PUBLIC_QUERY_STALE_MS = 15_000;

export function openFormsQueryOptions() {
	return queryOptions({
		queryKey: formQueryKeys.openList(),
		queryFn: () => listOpenFormsFn(),
		staleTime: PUBLIC_QUERY_STALE_MS,
	});
}

export function publicFormQueryOptions(slug: string) {
	return queryOptions({
		queryKey: formQueryKeys.publicForm(slug),
		queryFn: () => getPublicFormFn({ data: { slug } }),
		staleTime: PUBLIC_QUERY_STALE_MS,
	});
}

export function adminFormsQueryOptions() {
	return queryOptions({
		queryKey: formQueryKeys.adminList(),
		queryFn: () => listFormsFn(),
	});
}

export function formSummaryQueryOptions(formId: string) {
	return queryOptions({
		queryKey: formQueryKeys.summary(formId),
		queryFn: () => getFormSummaryFn({ data: { formId } }),
	});
}

export function formEditorQueryOptions(formId: string) {
	return queryOptions({
		queryKey: formQueryKeys.editor(formId),
		queryFn: () => getFormEditorFn({ data: { formId } }),
	});
}

export function draftPreviewQueryOptions(formId: string) {
	return queryOptions({
		queryKey: formQueryKeys.preview(formId),
		queryFn: () => getDraftPreviewFn({ data: { formId } }),
	});
}

export function sheetSettingsQueryOptions(formId: string) {
	return queryOptions({
		queryKey: formQueryKeys.sheetSettings(formId),
		queryFn: () => getSheetSettingsFn({ data: { formId } }),
	});
}

export function draftUpgradeQueryOptions(formId: string) {
	return queryOptions({
		queryKey: formQueryKeys.draftUpgrade(formId),
		queryFn: () => getDraftUpgradeStatusFn({ data: { formId } }),
	});
}
