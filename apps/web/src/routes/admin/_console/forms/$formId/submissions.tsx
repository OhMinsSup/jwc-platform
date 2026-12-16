import { Callout } from "@jwc/ui-patterns/components/callout";
import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { useState } from "react";

import { emptySubmissionTable } from "../../../../../features/submissions/domain/submission-table";
import {
	listSubmissionsFn,
	markPaidFn,
} from "../../../../../features/submissions/functions";
import { SubmissionsWorkspace } from "../../../../../features/submissions/ui/submissions-workspace";

export const Route = createFileRoute(
	"/admin/_console/forms/$formId/submissions",
)({
	loader: async ({ params }) => {
		const result = await listSubmissionsFn({ data: { formId: params.formId } });
		if (!result.ok) {
			if (result.code === "not_found") {
				throw notFound();
			}
			return {
				loadError: result.message,
				columns: [],
				table: emptySubmissionTable(0),
				payment: null,
			};
		}
		return { loadError: null, ...result.data };
	},
	component: SubmissionsPage,
});

/** 납입 여부를 보여 주는 화면은 응답 목록뿐이다. 폼 머리(제목·상태)는 다시 읽지 않는다 */
const SUBMISSIONS_ROUTE_ID = "/admin/_console/forms/$formId/submissions";

function SubmissionsPage() {
	const { loadError, columns, table, payment } = Route.useLoaderData();
	const router = useRouter();
	const [pendingId, setPendingId] = useState<string | null>(null);
	const [toggleError, setToggleError] = useState<string | null>(null);

	if (loadError) {
		return (
			<Callout role="alert" title="응답을 불러오지 못했습니다" tone="danger">
				<p>{loadError}</p>
			</Callout>
		);
	}

	const onTogglePaid = async (submissionId: string, paid: boolean) => {
		setPendingId(submissionId);
		try {
			const result = await markPaidFn({ data: { submissionId, paid } });
			setToggleError(result.ok ? null : result.message);
			await router.invalidate({
				filter: (match) => match.routeId === SUBMISSIONS_ROUTE_ID,
			});
		} catch {
			setToggleError(
				"납입 상태를 바꾸지 못했습니다. 잠시 후 다시 시도해주세요.",
			);
		}
		setPendingId(null);
	};

	return (
		<SubmissionsWorkspace
			columns={columns}
			onTogglePaid={onTogglePaid}
			payment={payment}
			pendingId={pendingId}
			table={table}
			toggleError={toggleError}
		/>
	);
}
