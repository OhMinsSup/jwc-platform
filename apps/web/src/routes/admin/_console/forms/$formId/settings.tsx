import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";

import {
	draftUpgradeQueryOptions,
	formSummaryQueryOptions,
	sheetSettingsQueryOptions,
} from "../../../../../features/forms/queries";
import { DeleteFormSection } from "../../../../../features/forms/ui/delete-form-dialog";
import { DraftUpgradeSection } from "../../../../../features/forms/ui/draft-upgrade-section";
import { ListingSection } from "../../../../../features/forms/ui/listing-section";
import { SheetMigrationSection } from "../../../../../features/forms/ui/sheet-migration-section";
import { SheetSettingsForm } from "../../../../../features/forms/ui/sheet-settings-form";

/** 폼 설정: 신청서 목록 표시, 응답을 저장할 스프레드시트·탭, 초안 업그레이드·시트 마이그레이션, 폼 삭제 */
export const Route = createFileRoute("/admin/_console/forms/$formId/settings")({
	loader: async ({ context, params }) => {
		const [settingsResult, summaryResult, upgradeResult] = await Promise.all([
			context.queryClient.query({
				...sheetSettingsQueryOptions(params.formId),
				staleTime: 0,
			}),
			context.queryClient.query(formSummaryQueryOptions(params.formId)),
			context.queryClient.query({
				...draftUpgradeQueryOptions(params.formId),
				staleTime: 0,
			}),
		]);
		if (!settingsResult.ok || !summaryResult.ok) {
			throw notFound();
		}
		return {
			settings: settingsResult.data,
			summary: summaryResult.data,
			upgrade: upgradeResult.ok
				? upgradeResult.data
				: { applicable: false, issues: [], summary: [] },
		};
	},
	component: SettingsPage,
});

function SettingsPage() {
	const { formId } = Route.useParams();
	const fallback = Route.useLoaderData();
	const { data: settingsResult } = useSuspenseQuery(
		sheetSettingsQueryOptions(formId),
	);
	const { data: summaryResult } = useSuspenseQuery(
		formSummaryQueryOptions(formId),
	);
	const { data: upgradeResult } = useSuspenseQuery(
		draftUpgradeQueryOptions(formId),
	);
	const settings = settingsResult.ok ? settingsResult.data : fallback.settings;
	const summary = summaryResult.ok ? summaryResult.data : fallback.summary;
	const upgrade = upgradeResult.ok ? upgradeResult.data : fallback.upgrade;
	return (
		<div className="space-y-10">
			<ListingSection form={summary} />
			<SheetSettingsForm settings={settings} />
			<DraftUpgradeSection formId={formId} status={upgrade} />
			{settings.published && <SheetMigrationSection formId={formId} />}
			<DeleteFormSection form={summary} />
		</div>
	);
}
