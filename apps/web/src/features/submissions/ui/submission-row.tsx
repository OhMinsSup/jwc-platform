import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import { cn } from "@jwc/ui/lib/utils";
import { Check, Loader2, TriangleAlert } from "lucide-react";

import { rowPaymentState } from "../domain/submission-table";
import type { SubmissionTable } from "../domain/submission-table";

/** 응답 표/카드가 함께 쓰는 작은 조각 (납입 버튼, 이름, 시트 값 확인 표시). 행은 표의 행 번호로 가리킨다 */

export interface SubmissionColumn {
	id: string;
	label: string;
}

/** 행 하나에 붙는 동작: 납입 토글과 진행 중인 응답 */
export interface RowActions {
	onTogglePaid: (row: number) => void;
	pendingId: string | null;
}

interface PaidToggleProps extends RowActions {
	name: string;
	row: number;
	table: SubmissionTable;
}

/**
 * 납입 상태 = 누르면 바뀌는 상태 버튼 (aria-pressed). 색 + 아이콘 + 글자로 구분.
 * 낼 돈이 없는 응답(0원, 회비 면제)은 토글 대신 "면제" 배지를 보인다.
 */
export function PaidToggle({
	table,
	row,
	name,
	pendingId,
	onTogglePaid,
}: PaidToggleProps) {
	const paid = table.paid[row] === true;
	const pending = pendingId === table.ids[row];
	if (rowPaymentState(table, row) === "free") {
		return (
			<StatusBadge
				hint={`${name}: 낼 회비가 없는 응답`}
				label="면제"
				tone="brand"
			/>
		);
	}
	return (
		<button
			aria-label={`${name} 납입 여부`}
			aria-pressed={paid}
			className={cn(
				"focus-visible:ring-ring-halo type-caption1 inline-flex h-7 flex-none cursor-pointer items-center gap-1 rounded-sm border px-2.5 font-semibold whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:outline-none disabled:cursor-wait disabled:opacity-60",
				paid
					? "bg-success-soft text-success-ink border-transparent"
					: "border-input text-muted-foreground hover:border-border-strong hover:text-foreground border-dashed",
			)}
			disabled={pending}
			onClick={() => onTogglePaid(row)}
			type="button"
		>
			{pending ? (
				<Loader2 aria-hidden className="h-3 w-3 animate-spin" />
			) : (
				paid && <Check aria-hidden className="h-3 w-3" />
			)}
			{paid ? "납입" : "미납"}
		</button>
	);
}

/** 첫 열(이름 등)이 비어 있거나 없을 때 버튼 이름 */
const FALLBACK_ROW_NAME = "응답";

/** 납입 버튼 이름: 첫 열 값. 빈 문자열도 비어 있음으로 본다 */
export function rowName(table: SubmissionTable, row: number) {
	const cell = table.cells[0]?.[row];
	return cell === undefined || cell === "" ? FALLBACK_ROW_NAME : cell;
}

/** 시트 값 확인 필요 표시. 아이콘 + 화면 낭독기용 문장 + 툴팁 */
export function IssueMark({ headers }: { headers: readonly string[] }) {
	const label = `시트 값 확인 필요: ${headers.join(", ")}`;
	return (
		<span className="text-warning mr-1 inline-flex align-[-2px]" title={label}>
			<TriangleAlert aria-hidden className="h-3.5 w-3.5" />
			<span className="sr-only">{label}</span>
		</span>
	);
}
