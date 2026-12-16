import { keysOf } from "@jwc/common/object";
import { owesPayment } from "@jwc/form-core/payment";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { CountFilter } from "@jwc/ui-patterns/components/count-filter";
import { EmptyState } from "@jwc/ui-patterns/components/empty-state";
import { SearchInput } from "@jwc/ui-patterns/components/search-input";
import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { Inbox } from "lucide-react";
import { useState } from "react";

import { summarizePayment } from "../../../../../features/submissions/domain/payment";
import {
	emptySubmissionTable,
	groupLabelOf,
	rowCells,
} from "../../../../../features/submissions/domain/submission-table";
import type { SubmissionTable } from "../../../../../features/submissions/domain/submission-table";
import {
	listSubmissionsFn,
	markPaidFn,
} from "../../../../../features/submissions/functions";
import { PaymentTrack } from "../../../../../features/submissions/ui/payment-track";
import { SubmissionsTable } from "../../../../../features/submissions/ui/submissions-table";
import { formatCount } from "../../../../../platform/format";
import { matchesQuery } from "../../../../../platform/list-filter";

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

/** 납입 필터 → 행 조건(납입·금액 열만 본다). 필터가 늘면 이 표에 한 줄 추가 */
const PAID_FILTERS = {
	all: { label: "전체", test: () => true },
	unpaid: {
		label: "미납",
		test: (table: SubmissionTable, row: number) =>
			table.paid[row] !== true && owesPayment(table.amount[row] ?? null),
	},
	paid: {
		label: "납입",
		test: (table: SubmissionTable, row: number) =>
			table.paid[row] === true && owesPayment(table.amount[row] ?? null),
	},
	exempt: {
		label: "면제",
		test: (table: SubmissionTable, row: number) =>
			!owesPayment(table.amount[row] ?? null),
	},
} as const;
type PaidFilter = keyof typeof PAID_FILTERS;

/** 납입 여부를 보여 주는 화면은 응답 목록뿐이다. 폼 머리(제목·상태)는 다시 읽지 않는다 */
const SUBMISSIONS_ROUTE_ID = "/admin/_console/forms/$formId/submissions";

/** 납입 토글 → D1 반영 + 시트 갱신 요청 → 목록 다시 읽기 */
function usePaidToggle() {
	const router = useRouter();
	const [pendingId, setPendingId] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const toggle = async (table: SubmissionTable, row: number) => {
		const submissionId = table.ids[row];
		if (submissionId === undefined) {
			return;
		}
		setPendingId(submissionId);
		try {
			const result = await markPaidFn({
				data: { submissionId, paid: table.paid[row] !== true },
			});
			setError(result.ok ? null : result.message);
			await router.invalidate({
				filter: (match) => match.routeId === SUBMISSIONS_ROUTE_ID,
			});
		} catch {
			setError("납입 상태를 바꾸지 못했습니다. 잠시 후 다시 시도해주세요.");
		}
		setPendingId(null);
	};
	return { pendingId, error, toggle };
}

/** 조건에 맞는 행 번호 */
function rowsWhere(
	table: SubmissionTable,
	test: (table: SubmissionTable, row: number) => boolean,
): number[] {
	const rows: number[] = [];
	for (let row = 0; row < table.ids.length; row += 1) {
		if (test(table, row)) {
			rows.push(row);
		}
	}
	return rows;
}

/** 필터 + 검색 상태와 그 결과(보이는 행 번호, 개수)를 한 곳에서 파생 */
function useSubmissionFilter(table: SubmissionTable, hasExemption: boolean) {
	const [filter, setFilter] = useState<PaidFilter>("all");
	const [query, setQuery] = useState("");
	const visible = rowsWhere(
		table,
		(_, row) =>
			PAID_FILTERS[filter].test(table, row) &&
			matchesQuery(
				query,
				...rowCells(table, row),
				groupLabelOf(table, row) ?? "",
			),
	);
	const allOptions = keysOf(PAID_FILTERS).map((value) => ({
		value,
		label: PAID_FILTERS[value].label,
		count: rowsWhere(table, PAID_FILTERS[value].test).length,
	}));
	const options = allOptions.filter(
		(option) => option.value !== "exempt" || hasExemption || option.count > 0,
	);
	return { filter, setFilter, query, setQuery, visible, options };
}

function SheetNote() {
	return (
		<p className="text-muted-foreground type-label2">
			질문 일부만 보여줍니다. 전체 답변은 위쪽 “응답 시트”에서 확인하세요. 납입
			여부를 바꾸면 시트에도 바로 반영됩니다.
		</p>
	);
}

/** 표 머리줄: 지금 보이는 응답 수 + 검색 */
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

function ErrorText({ message }: { message: string | null }) {
	return message ? (
		<p className="text-destructive text-sm" role="alert">
			{message}
		</p>
	) : null;
}

function NoSubmissions() {
	return (
		<EmptyState
			description="신청 링크를 공유하면 응답이 여기에 쌓입니다."
			icon={Inbox}
			title="아직 응답이 없습니다"
		/>
	);
}

/** 거르기/검색 결과가 비었을 때 다음 할 일 */
function NoMatchNote() {
	return (
		<p className="text-muted-foreground text-sm">
			조건에 맞는 응답이 없습니다. 필터나 검색어를 바꿔보세요.
		</p>
	);
}

function LoadError({ message }: { message: string }) {
	return (
		<Callout role="alert" title="응답을 불러오지 못했습니다" tone="danger">
			<p>{message}</p>
		</Callout>
	);
}

function SubmissionsPage() {
	const { loadError, columns, table, payment } = Route.useLoaderData();
	const { pendingId, error, toggle } = usePaidToggle();
	const { filter, setFilter, query, setQuery, visible, options } =
		useSubmissionFilter(table, payment?.hasExemption ?? false);
	if (loadError) {
		return <LoadError message={loadError} />;
	}
	if (table.ids.length === 0) {
		return <NoSubmissions />;
	}
	return (
		<div className="space-y-6">
			{payment && (
				<PaymentTrack
					account={payment.account}
					groupLabel={payment.groupLabel}
					onShowUnpaid={() => setFilter("unpaid")}
					summary={summarizePayment(table)}
				/>
			)}
			<CountFilter
				label="납입 상태로 거르기"
				onChange={setFilter}
				options={options}
				value={filter}
			/>
			<ErrorText message={error} />
			<SubmissionsTable
				columns={columns}
				header={
					<TableHeader
						count={visible.length}
						onQuery={setQuery}
						query={query}
						title={`${PAID_FILTERS[filter].label} 응답`}
					/>
				}
				onTogglePaid={(row) => toggle(table, row)}
				pendingId={pendingId}
				rows={visible}
				table={table}
			/>
			{visible.length === 0 && <NoMatchNote />}
			<SheetNote />
		</div>
	);
}
