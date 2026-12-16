import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";

import { sheetSettingsQueryOptions } from "../../../../../features/forms/queries";
import { SheetSettingsForm } from "../../../../../features/forms/ui/sheet-settings-form";

/** 폼 설정: 응답을 저장할 스프레드시트와 탭 */
export const Route = createFileRoute("/admin/_console/forms/$formId/settings")({
	loader: async ({ context, params }) => {
		const result = await context.queryClient.query({
			...sheetSettingsQueryOptions(params.formId),
			staleTime: 0,
		});
		if (!result.ok) {
			throw notFound();
		}
		return result.data;
	},
	component: SettingsPage,
});

function SettingsPage() {
	const { formId } = Route.useParams();
	const fallback = Route.useLoaderData();
	const { data: result } = useSuspenseQuery(sheetSettingsQueryOptions(formId));
	const settings = result.ok ? result.data : fallback;
	return <SheetSettingsForm settings={settings} />;
}
