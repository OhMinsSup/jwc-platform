import { Callout } from "@jwc/ui-patterns/components/callout";
import {
	useMutation,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { startTransition, useOptimistic, useState } from "react";

import { formSummaryQueryOptions } from "../../../../../features/forms/queries";
import { formPushSummaryQueryOptions } from "../../../../../features/push/queries";
import { SendPushBar } from "../../../../../features/push/ui/send-push-dialog";
import { summarizePayment } from "../../../../../features/submissions/domain/payment";
import { emptySubmissionTable } from "../../../../../features/submissions/domain/submission-table";
import type { SubmissionTable } from "../../../../../features/submissions/domain/submission-table";
import { markPaidFn } from "../../../../../features/submissions/functions";
import {
	submissionQueryKeys,
	submissionsListQueryOptions,
} from "../../../../../features/submissions/queries";
import { SubmissionsWorkspace } from "../../../../../features/submissions/ui/submissions-workspace";

export const Route = createFileRoute(
	"/admin/_console/forms/$formId/submissions",
)({
	loader: async ({ context, params }) => {
		const [result] = await Promise.all([
			context.queryClient.query({
				...submissionsListQueryOptions(params.formId),
				staleTime: 0,
			}),
			context.queryClient.query({
				...formPushSummaryQueryOptions(params.formId),
				staleTime: 0,
			}),
			context.queryClient.query(formSummaryQueryOptions(params.formId)),
		]);
		if (!result.ok && result.code === "not_found") {
			throw notFound();
		}
		return null;
	},
	component: SubmissionsPage,
});

function withOptimisticPaid(
	table: SubmissionTable,
	patch: { paid: boolean; submissionId: string },
): SubmissionTable {
	const index = table.ids.indexOf(patch.submissionId);
	if (index === -1) {
		return table;
	}
	const paid = [...table.paid];
	paid[index] = patch.paid;
	return { ...table, paid };
}

function useOptimisticPaidToggle(formId: string, serverTable: SubmissionTable) {
	const queryClient = useQueryClient();
	const [toggleError, setToggleError] = useState<string | null>(null);
	const [optimisticTable, applyOptimisticPaid] = useOptimistic(
		serverTable,
		withOptimisticPaid,
	);
	const mutation = useMutation({
		mutationFn: (input: { submissionId: string; paid: boolean }) =>
			markPaidFn({ data: input }),
	});
	const handleTogglePaid = (
		submissionId: string,
		paid: boolean,
	): Promise<void> => {
		startTransition(async () => {
			applyOptimisticPaid({ submissionId, paid });
			try {
				const outcome = await mutation.mutateAsync({ submissionId, paid });
				setToggleError(outcome.ok ? null : outcome.message);
				await queryClient.invalidateQueries({
					queryKey: submissionQueryKeys.list(formId),
				});
			} catch {
				setToggleError(
					"납입 상태를 바꾸지 못했습니다. 잠시 후 다시 시도해주세요.",
				);
			}
		});
		return Promise.resolve();
	};
	return {
		handleTogglePaid,
		optimisticTable,
		pendingId: mutation.isPending
			? (mutation.variables?.submissionId ?? null)
			: null,
		toggleError,
	};
}

function useSubmissionsPageData(formId: string) {
	const { data: result } = useSuspenseQuery(
		submissionsListQueryOptions(formId),
	);
	const { data: pushSummaryResult } = useSuspenseQuery(
		formPushSummaryQueryOptions(formId),
	);
	const { data: formSummaryResult } = useSuspenseQuery(
		formSummaryQueryOptions(formId),
	);
	return {
		formTitle: formSummaryResult.ok ? formSummaryResult.data.title : "안내",
		pushSummary: pushSummaryResult.ok
			? pushSummaryResult.data
			: { enabled: false, subscribedDevices: 0 },
		result,
	};
}

function SubmissionsPage() {
	const { formId } = Route.useParams();
	const { formTitle, pushSummary, result } = useSubmissionsPageData(formId);
	const serverTable = result.ok ? result.data.table : emptySubmissionTable(0);
	const toggle = useOptimisticPaidToggle(formId, serverTable);

	if (!result.ok) {
		return (
			<Callout role="alert" title="응답을 불러오지 못했습니다" tone="danger">
				<p>{result.message}</p>
			</Callout>
		);
	}

	const summary = summarizePayment(toggle.optimisticTable);
	return (
		<div className="space-y-6">
			<SendPushBar
				audienceCounts={{
					all: summary.total,
					paid: summary.paidCount,
					unpaid: summary.unpaidCount,
				}}
				enabled={pushSummary.enabled}
				formId={formId}
				formTitle={formTitle}
				key={formId}
				subscribedDevices={pushSummary.subscribedDevices}
			/>
			<SubmissionsWorkspace
				columns={result.data.columns}
				onTogglePaid={toggle.handleTogglePaid}
				payment={result.data.payment}
				pendingId={toggle.pendingId}
				summary={summary}
				table={toggle.optimisticTable}
				toggleError={toggle.toggleError}
			/>
		</div>
	);
}
