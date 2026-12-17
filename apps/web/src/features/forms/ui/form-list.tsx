import { keysOf } from "@jwc/common/object";
import type { FormStatus } from "@jwc/form-core/definition/acceptance";
import { CopyButton } from "@jwc/ui-patterns/components/copy-button";
import { CountFilter } from "@jwc/ui-patterns/components/count-filter";
import { SearchInput } from "@jwc/ui-patterns/components/search-input";
import { Button } from "@jwc/ui/components/button";
import { Link } from "@tanstack/react-router";
import { ChevronRight, Trash2 } from "lucide-react";
import { useDeferredValue, useState, useTransition } from "react";

import { formatCount } from "../../../platform/format";
import {
	countByStatus,
	matchesNormalizedQuery,
	normalizeQuery,
} from "../../../platform/list-filter";
import type { StatusFilter } from "../../../platform/list-filter";
import { formPath } from "../../../platform/search";
import { DateTimeText } from "../../../platform/ui/date-time-text";
import { FORM_STATUS_META } from "../domain/form-status";
import { DeleteFormDialog } from "./delete-form-dialog";
import { FormStatusBadge } from "./form-status-badge";
import { ListingBadge } from "./listing-section";

export interface FormSummary {
	id: string;
	slug: string;
	status: FormStatus;
	listed: boolean;
	submissionCount: number;
	title: string;
	updatedAt: number;
}

const STATUSES = keysOf(FORM_STATUS_META);

/** 열 배치: 태블릿(md) 이상에서 5열 표, 좁은 화면은 2열 카드. 제목·주소가 가장 넓고 숫자 열은 오른쪽 정렬 */
const ROW_GRID =
	"md:grid-cols-[minmax(0,1fr)_6.5rem_5rem_9.5rem_3.75rem] md:gap-x-6";

function FormRowActions({
	form,
	onDelete,
}: {
	form: FormSummary;
	onDelete: (form: FormSummary) => void;
}) {
	return (
		<div className="flex items-center justify-end gap-1.5 md:contents">
			<p className="text-muted-foreground type-label2 text-right tabular-nums">
				<span className="sr-only">마지막 수정 </span>
				<DateTimeText value={form.updatedAt} />
			</p>
			<div className="flex items-center justify-end gap-1">
				<Button
					aria-label={`${form.title} 삭제`}
					className="text-muted-foreground hover:text-destructive relative z-10 h-8 w-8"
					onClick={() => onDelete(form)}
					size="icon-sm"
					title="폼 삭제"
					variant="ghost"
				>
					<Trash2 aria-hidden className="h-4 w-4" />
				</Button>
				<ChevronRight
					aria-hidden
					className="text-muted-foreground hidden h-4 w-4 transition-transform group-hover:translate-x-0.5 md:block"
				/>
			</div>
		</div>
	);
}

/**
 * 한 줄 = 폼 하나 (카드 하나 안에서 행 구분선으로 나눈다).
 * 제목 링크가 행 전체를 덮어(stretched link) 어디를 눌러도 열리고, 복사·삭제 버튼만 그 위로 올라와 따로 동작한다.
 */
function FormRow({
	form,
	onDelete,
	origin,
}: {
	form: FormSummary;
	onDelete: (form: FormSummary) => void;
	origin: string;
}) {
	const publicPath = formPath(form.slug);
	return (
		<li
			className={`group hover:bg-raised relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3.5 transition-colors sm:px-5 ${ROW_GRID}`}
		>
			<div className="min-w-0">
				<Link
					className="focus-visible:after:ring-ring type-body2 block truncate font-semibold after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset"
					params={{ formId: form.id }}
					to="/admin/forms/$formId"
				>
					{form.title}
				</Link>
				<span className="text-muted-foreground type-label2 mt-0.5 flex items-center gap-1">
					<span className="truncate">{publicPath}</span>
					<CopyButton
						label={`${form.title} 신청 링크 복사`}
						text={`${origin}${publicPath}`}
					/>
					<ListingBadge
						className="relative z-10 shrink-0"
						listed={form.listed}
					/>
				</span>
			</div>
			<FormStatusBadge
				className="justify-self-end md:justify-self-start"
				status={form.status}
			/>
			<p className="text-sm tabular-nums md:text-right">
				<span className="font-semibold">
					{formatCount(form.submissionCount)}
				</span>
				<span className="text-muted-foreground ml-0.5">건</span>
			</p>
			<FormRowActions form={form} onDelete={onDelete} />
		</li>
	);
}

function ListColumns() {
	return (
		<div
			aria-hidden
			className={`text-muted-foreground hidden border-b px-5 py-2.5 text-xs md:grid ${ROW_GRID}`}
		>
			<span>제목 · 신청 주소</span>
			<span>상태</span>
			<span className="text-right">응답</span>
			<span className="text-right">마지막 수정</span>
		</div>
	);
}

function useFormFilter(forms: readonly FormSummary[]) {
	const [query, setQuery] = useState("");
	const deferredQuery = useDeferredValue(query, "");
	const [status, setStatus] = useState<StatusFilter<FormStatus>>("all");
	const [, startTransition] = useTransition();
	const selectStatus = (next: StatusFilter<FormStatus>) =>
		startTransition(() => setStatus(next));
	const { counts, total } = countByStatus(forms, STATUSES);
	const needle = normalizeQuery(deferredQuery);
	const visible = forms.filter(
		(form) =>
			(status === "all" || form.status === status) &&
			(matchesNormalizedQuery(needle, form.title) ||
				matchesNormalizedQuery(needle, form.slug)),
	);
	const options = [
		{ value: "all" as const, label: "전체", count: total },
		...STATUSES.map((s, index) => ({
			value: s,
			label: FORM_STATUS_META[s].label,
			count: counts[index] ?? 0,
		})),
	];
	return { query, setQuery, status, setStatus: selectStatus, visible, options };
}

interface FormListCardProps {
	onDelete: (form: FormSummary) => void;
	onQueryChange: (query: string) => void;
	origin: string;
	query: string;
	status: StatusFilter<FormStatus>;
	visible: readonly FormSummary[];
}

function FormListCard({
	onDelete,
	onQueryChange,
	origin,
	query,
	status,
	visible,
}: FormListCardProps) {
	return (
		<div className="bg-card border-border rounded-2xl border">
			<div className="border-rule flex flex-wrap items-center justify-between gap-3 border-b px-5 py-3.5">
				<h2 className="type-headline2 font-semibold">
					{status === "all"
						? "모든 폼"
						: `${FORM_STATUS_META[status].label} 폼`}
					<span className="text-muted-foreground ml-1.5 font-normal tabular-nums">
						{formatCount(visible.length)}
					</span>
				</h2>
				<SearchInput
					label="제목이나 주소로 검색"
					onChange={onQueryChange}
					value={query}
				/>
			</div>
			{visible.length === 0 ? (
				<p className="text-muted-foreground px-5 py-8 text-center text-sm">
					조건에 맞는 폼이 없습니다. 검색어나 상태를 바꿔보세요.
				</p>
			) : (
				<>
					<ListColumns />
					<ul className="divide-rule divide-y">
						{visible.map((form) => (
							<FormRow
								form={form}
								key={form.id}
								onDelete={onDelete}
								origin={origin}
							/>
						))}
					</ul>
				</>
			)}
		</div>
	);
}

/** 개수 카드(= 상태 거르개) + 검색 + 목록. 필터링은 메모리의 목록으로 (폼 수가 적은 운영 규모) */
export function FormList({ forms }: { forms: readonly FormSummary[] }) {
	const { query, setQuery, status, setStatus, visible, options } =
		useFormFilter(forms);
	const [deletingForm, setDeletingForm] = useState<FormSummary | null>(null);
	const origin = typeof window === "undefined" ? "" : window.location.origin;
	return (
		<section aria-label="폼 목록" className="space-y-4">
			<CountFilter
				label="상태로 거르기"
				onChange={setStatus}
				options={options}
				value={status}
			/>
			<FormListCard
				onDelete={setDeletingForm}
				onQueryChange={setQuery}
				origin={origin}
				query={query}
				status={status}
				visible={visible}
			/>
			<DeleteFormDialog
				form={deletingForm}
				onOpenChange={(open) => !open && setDeletingForm(null)}
			/>
		</section>
	);
}
