import { Callout } from "@jwc/ui-patterns/components/callout";
import { CountFilter } from "@jwc/ui-patterns/components/count-filter";
import { EmptyState } from "@jwc/ui-patterns/components/empty-state";
import { SearchInput } from "@jwc/ui-patterns/components/search-input";
import { Inbox } from "lucide-react";
import { useDeferredValue, useState, useTransition } from "react";

import { formatCount } from "../../../platform/format";
import { summarizePayment } from "../domain/payment";
import type { PaymentSummary } from "../domain/payment";
import { filterSubmissionRows, PAID_FILTERS } from "../domain/submission-table";
import type { PaidFilter, SubmissionTable } from "../domain/submission-table";
import { PaymentTrack } from "./payment-track";
import type { SubmissionColumn } from "./submission-row";
import { SubmissionsTable } from "./submissions-table";

interface PaymentViewConfig {
	account: string;
	groupLabel: string | null;
	hasExemption: boolean;
}

interface SubmissionsWorkspaceProps {
	columns: readonly SubmissionColumn[];
	onTogglePaid: (submissionId: string, paid: boolean) => Promise<void>;
	payment: PaymentViewConfig | null;
	pendingId: string | null;
	table: SubmissionTable;
	toggleError: string | null;
}

function buildFilterOptions(summary: PaymentSummary, hasExemption: boolean) {
	const counts: Record<PaidFilter, number> = {
		all: summary.total,
		unpaid: summary.unpaidCount,
		paid: summary.paidCount,
		exempt: summary.exemptCount,
	};
	const keys: PaidFilter[] =
		hasExemption || summary.exemptCount > 0
			? ["all", "unpaid", "paid", "exempt"]
			: ["all", "unpaid", "paid"];
	return keys.map((value) => ({
		value,
		label: PAID_FILTERS[value].label,
		count: counts[value],
	}));
}

function TableHeader({
	title,
	count,
	query,
	onQuery,
}: {
	title: string;
	count: number;
	query: string;
	onQuery: (value: string) => void;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 border-b px-4 py-3">
			<h2 className="text-base font-semibold">
				{title}
				<span className="text-muted-foreground ml-1.5 font-normal tabular-nums">
					{formatCount(count)}
				</span>
			</h2>
			<SearchInput
				label="이름, 연락처 등으로 검색"
				onChange={onQuery}
				value={query}
			/>
		</div>
	);
}

interface WorkspaceTableProps {
	columns: readonly SubmissionColumn[];
	filter: PaidFilter;
	onQuery: (value: string) => void;
	onTogglePaid: (submissionId: string, paid: boolean) => Promise<void>;
	pendingId: string | null;
	query: string;
	table: SubmissionTable;
	visible: readonly number[];
}

function WorkspaceTable({
	columns,
	filter,
	onQuery,
	onTogglePaid,
	pendingId,
	query,
	table,
	visible,
}: WorkspaceTableProps) {
	return (
		<>
			<SubmissionsTable
				columns={columns}
				header={
					<TableHeader
						count={visible.length}
						onQuery={onQuery}
						query={query}
						title={`${PAID_FILTERS[filter].label} 응답`}
					/>
				}
				onTogglePaid={(row) => {
					const submissionId = table.ids[row];
					if (submissionId !== undefined) {
						void onTogglePaid(submissionId, table.paid[row] !== true);
					}
				}}
				pendingId={pendingId}
				rows={visible}
				table={table}
			/>
			{visible.length === 0 && (
				<p className="text-muted-foreground text-sm">
					조건에 맞는 응답이 없습니다. 필터나 검색어를 바꿔보세요.
				</p>
			)}
			<p className="text-muted-foreground type-label2">
				질문 일부만 보여줍니다. 전체 답변은 위쪽 “응답 시트”에서 확인하세요.
				납입 여부를 바꾸면 시트에도 바로 반영됩니다.
			</p>
		</>
	);
}

function EmptySubmissions() {
	return (
		<EmptyState
			description="신청 링크를 공유하면 응답이 여기에 쌓입니다."
			icon={Inbox}
			title="아직 응답이 없습니다"
		/>
	);
}

/** 관리자 응답 목록 작업 공간: 회비 집계 + 납입 필터/검색 + 응답 표 */
export function SubmissionsWorkspace(props: SubmissionsWorkspaceProps) {
	const [filter, setFilter] = useState<PaidFilter>("all");
	const [query, setQuery] = useState("");
	const deferredQuery = useDeferredValue(query, "");
	const [, startTransition] = useTransition();
	const selectFilter = (next: PaidFilter) =>
		startTransition(() => setFilter(next));
	if (props.table.ids.length === 0) {
		return <EmptySubmissions />;
	}
	// 집계 한 번으로 PaymentTrack과 필터 개수를 함께 파생한다 (중복 행 스캔 방지)
	const summary = summarizePayment(props.table);
	const options = buildFilterOptions(
		summary,
		props.payment?.hasExemption ?? false,
	);
	const visible = filterSubmissionRows(props.table, filter, deferredQuery);
	return (
		<div className="space-y-6">
			{props.payment && (
				<PaymentTrack
					account={props.payment.account}
					groupLabel={props.payment.groupLabel}
					onShowUnpaid={() => selectFilter("unpaid")}
					summary={summary}
				/>
			)}
			<CountFilter
				label="납입 상태로 거르기"
				onChange={selectFilter}
				options={options}
				value={filter}
			/>
			{props.toggleError && (
				<Callout role="alert" tone="danger">
					{props.toggleError}
				</Callout>
			)}
			<WorkspaceTable
				columns={props.columns}
				filter={filter}
				onQuery={setQuery}
				onTogglePaid={props.onTogglePaid}
				pendingId={props.pendingId}
				query={query}
				table={props.table}
				visible={visible}
			/>
		</div>
	);
}
