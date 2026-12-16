import { formatWon } from "../../../platform/format";
import { DateTimeText } from "../../../platform/ui/date-time-text";
import type { SubmissionTable } from "../domain/submission-table";
import { IssueMark, PaidToggle, rowName } from "./submission-row";
import type { RowActions } from "./submission-row";

/** 카드 둘째 줄에 보여 줄 질문 수 (첫 열 = 이름은 제목 줄에 있으므로 그다음부터) */
const DETAIL_COLUMN_COUNT = 3;

interface SubmissionCardsProps extends RowActions {
	/** 보일 행 번호 */
	rows: readonly number[];
	table: SubmissionTable;
}

/** 둘째 줄: 이름 다음 질문 몇 개의 값을 " · "로 잇는다 (빈 값은 건너뜀) */
function detailLine(table: SubmissionTable, row: number) {
	return table.cells
		.slice(1, 1 + DETAIL_COLUMN_COUNT)
		.map((values) => values[row])
		.filter((value) => value !== undefined && value !== "")
		.join(" · ");
}

interface CardProps extends RowActions {
	row: number;
	table: SubmissionTable;
}

function SubmissionCard({ table, row, ...actions }: CardProps) {
	const name = rowName(table, row);
	const details = detailLine(table, row);
	const issues = table.issueHeaders[row] ?? [];
	const amount = table.amount[row] ?? null;
	return (
		<li className="space-y-1 px-4 py-3.5">
			<div className="flex items-center justify-between gap-3">
				<p className="min-w-0 truncate font-semibold">
					{issues.length > 0 && <IssueMark headers={issues} />}
					{name}
				</p>
				<PaidToggle name={name} row={row} table={table} {...actions} />
			</div>
			{details && (
				<p className="text-muted-foreground type-label2 truncate">{details}</p>
			)}
			<p className="text-faint-foreground type-caption1 flex flex-wrap gap-x-2 tabular-nums">
				{amount !== null && (
					<span className="text-foreground font-medium">
						{formatWon(amount)}
					</span>
				)}
				<DateTimeText value={table.submittedAt[row] ?? ""} />
			</p>
		</li>
	);
}

/**
 * 좁은 화면용 응답 목록. 표의 가로 스크롤 대신 응답 하나 = 카드 한 줄 묶음:
 * 이름 + 납입 버튼 / 주요 답변 / 회비 · 제출일시.
 */
export function SubmissionCards({
	table,
	rows,
	...actions
}: SubmissionCardsProps) {
	return (
		<ul className="divide-rule divide-y md:hidden">
			{rows.map((row) => (
				<SubmissionCard
					key={table.ids[row]}
					row={row}
					table={table}
					{...actions}
				/>
			))}
		</ul>
	);
}
