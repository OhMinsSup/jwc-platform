import { formatWon, owesPayment } from "@jwc/form-core/payment";
import { CopyButton } from "@jwc/ui-patterns/components/copy-button";
import { Button } from "@jwc/ui/components/button";

import { formatCount } from "../../../platform/format";
import type { PaymentSummary } from "../domain/payment";

interface PaymentTrackProps {
	/** 입금 계좌 (정의의 payment.account) */
	account: string;
	/** 옵션별 금액일 때 그 질문 이름 (예: "숙박 형태") */
	groupLabel: string | null;
	onShowUnpaid: () => void;
	summary: PaymentSummary;
}

const PERCENT = 100;

/** 받은 비율 (0~100). 받을 금액이 0이면 0 */
function collectedPercent(summary: PaymentSummary): number {
	return summary.expected === 0
		? 0
		: (summary.collected / summary.expected) * PERCENT;
}

/** 머리 수치: 화면의 질문("누가 아직 안 냈나")에 답하는 가장 큰 숫자 */
function LeadFigure({ summary }: { summary: PaymentSummary }) {
	if (summary.unpaidCount === 0) {
		if (summary.paidCount === 0 && summary.exemptCount > 0) {
			return (
				<p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
					<span className="type-title2 font-bold tabular-nums">
						면제 {formatCount(summary.exemptCount)}
						<span className="text-muted-foreground type-headline1 ml-0.5 font-normal">
							명
						</span>
					</span>
					<span className="text-muted-foreground type-headline1">
						낼 회비가 없습니다
					</span>
				</p>
			);
		}
		return <p className="type-title2 font-bold">모두 납입했습니다</p>;
	}
	return (
		<p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
			<span className="type-title2 font-bold tabular-nums">
				미납 {formatCount(summary.unpaidCount)}
				<span className="text-muted-foreground type-headline1 ml-0.5 font-normal">
					명
				</span>
			</span>
			<span className="text-muted-foreground type-headline1 tabular-nums">
				{formatWon(summary.outstanding)} 남음
			</span>
		</p>
	);
}

function TrackTotals({
	payableCount,
	summary,
}: {
	payableCount: number;
	summary: PaymentSummary;
}) {
	return (
		<div className="type-label2 mt-2 flex flex-wrap justify-between gap-4 tabular-nums">
			<span>
				받음 {formatWon(summary.collected)}
				<span className="text-muted-foreground">
					{" "}
					· {formatCount(summary.paidCount)}명
				</span>
			</span>
			<span className="text-right">
				전체 {formatWon(summary.expected)}
				<span className="text-muted-foreground">
					{" "}
					· {formatCount(payableCount)}명
					{summary.exemptCount > 0 &&
						` · 면제 ${formatCount(summary.exemptCount)}명`}
				</span>
			</span>
		</div>
	);
}

/** 받은 금액 / 받을 금액 막대. 채운 길이 = 실제 비율, 양 끝에 라벨 */
function Track({ summary }: { summary: PaymentSummary }) {
	const payableCount = summary.total - summary.exemptCount;
	if (payableCount === 0 && summary.exemptCount > 0) {
		return (
			<p className="text-muted-foreground type-label2 tabular-nums">
				전체 {formatCount(summary.total)}명 · 면제{" "}
				{formatCount(summary.exemptCount)}명
			</p>
		);
	}
	const percent = collectedPercent(summary);
	return (
		<div>
			{/* 보조기술용 원생 meter + 눈으로 보는 막대 (meter 기본 모양은 브라우저마다 달라 그리지 않는다) */}
			<meter
				aria-label={`받을 회비 ${formatWon(summary.expected)} 중 ${formatWon(summary.collected)} 받음`}
				className="sr-only"
				max={summary.expected}
				min={0}
				value={summary.collected}
			/>
			<div
				aria-hidden
				className="bg-brand-track h-2.5 overflow-hidden rounded-full"
			>
				<div
					className="bg-brand h-full rounded-full"
					style={{ width: `${percent}%` }}
				/>
			</div>
			<TrackTotals payableCount={payableCount} summary={summary} />
		</div>
	);
}

/** 옵션(숙박 형태 등)별 인원과 납입 인원: 고정 폭 작은 열 */
function Groups({
	summary,
	groupLabel,
}: {
	summary: PaymentSummary;
	groupLabel: string | null;
}) {
	if (groupLabel === null && summary.groups.length <= 1) {
		return null;
	}
	return (
		<div>
			<h3 className="text-muted-foreground type-label2 mb-2 font-medium">
				{groupLabel ?? "구분"}별
			</h3>
			<dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
				{summary.groups.map((group) => {
					const exempt = !owesPayment(group.amount);
					return (
						<div key={group.label}>
							<dt className="type-label1 font-semibold">
								{group.label}
								{exempt ? (
									<span className="text-muted-foreground ml-1.5 font-normal">
										면제
									</span>
								) : (
									group.amount !== null && (
										<span className="text-muted-foreground ml-1.5 font-normal tabular-nums">
											{formatWon(group.amount)}
										</span>
									)
								)}
							</dt>
							<dd className="text-muted-foreground type-label2 tabular-nums">
								<span className="text-foreground">
									{formatCount(group.count)}명
								</span>
								{exempt
									? " · 회비 면제"
									: ` 중 납입 ${formatCount(group.paidCount)}`}
							</dd>
						</div>
					);
				})}
			</dl>
		</div>
	);
}

/**
 * 회비 납입 현황 (이 제품만의 블록): 미납 인원/금액을 머리 수치로, 받은 비율을 막대로, 옵션별 인원을 작은 열로.
 * 가장 잦은 일(미납자 확인)로 바로 가는 버튼을 머리 줄에 둔다.
 */
export function PaymentTrack({
	summary,
	account,
	groupLabel,
	onShowUnpaid,
}: PaymentTrackProps) {
	return (
		<section
			aria-labelledby="payment-heading"
			className="bg-card border-border space-y-5 rounded-2xl border p-5 sm:p-6"
		>
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="space-y-1">
					<h2 className="type-headline2 font-semibold" id="payment-heading">
						회비 납입
					</h2>
					<LeadFigure summary={summary} />
				</div>
				{summary.unpaidCount > 0 && (
					<Button onClick={onShowUnpaid} size="sm" variant="outline">
						미납 {formatCount(summary.unpaidCount)}명만 보기
					</Button>
				)}
			</div>
			<Track summary={summary} />
			<Groups groupLabel={groupLabel} summary={summary} />
			<div className="text-muted-foreground border-rule type-label2 flex flex-wrap items-center justify-between gap-2 border-t pt-4">
				<p className="min-w-0">
					입금 계좌 <span className="text-foreground">{account}</span>
				</p>
				<CopyButton label="계좌번호 복사" showLabel text={account} />
			</div>
		</section>
	);
}
