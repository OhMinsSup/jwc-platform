import { formatWon, paymentStateOf } from "@jwc/form-core/payment";
import type { PaymentState } from "@jwc/form-core/payment";
import { useState } from "react";
import type { ReactNode } from "react";

import { CopyButton } from "../components/copy-button";
import { VenueDirections } from "../components/map-directions";
import { AgentAvatar } from "./agent-avatar";
import type { ChatSubmissionRoom } from "./chat-drawer-rooms";
import { ReceiptDrawer, ReceiptHeader } from "./chat-receipt-drawer";

export interface ChatReceiptItem {
	label: string;
	value: string;
}

export interface ChatReceiptViewProps {
	account: string | null;
	amount: number | null;
	assistantName: string;
	currentSubmissionId: string;
	editAction?: ReactNode;
	exemption: string | null;
	formTitle: string;
	githubUrl?: string;
	items: readonly ChatReceiptItem[];
	onGoForm?: () => void;
	onGoHome?: () => void;
	onOpenLookup?: () => void;
	onSelectSubmission?: (submissionId: string) => void;
	paid: boolean;
	pushAction?: ReactNode;
	submissions?: readonly ChatSubmissionRoom[];
	submittedAt: ReactNode;
}

function UnpaidAccountCard(props: { account: string | null; amount: number }) {
	return (
		<div className="ob-bubble-agent space-y-2">
			<p className="type-body2">
				아래 계좌로 납부해 주시면 확인 후 입금 완료로 반영됩니다.
			</p>
			<div className="bg-raised border-border rounded-2xl border p-3.5">
				<p className="type-body2 flex flex-wrap items-baseline justify-between gap-2">
					<span className="text-muted-foreground">납부 금액</span>
					<strong className="type-headline2 font-bold tabular-nums">
						{formatWon(props.amount)}
					</strong>
				</p>
				{props.account && (
					<div className="mt-2 flex items-center justify-between gap-2">
						<p className="type-body2 min-w-0 font-semibold [overflow-wrap:anywhere] tabular-nums">
							{props.account}
						</p>
						<CopyButton label="계좌번호 복사" showLabel text={props.account} />
					</div>
				)}
			</div>
		</div>
	);
}

function PaymentSummaryBubble(props: {
	account: string | null;
	amount: number | null;
	exemption: string | null;
	payment: PaymentState | null;
}) {
	if (props.exemption) {
		return (
			<div className="ob-bubble-agent">
				<p className="type-body2">
					회비 면제 대상({props.exemption})이에요. 따로 입금하지 않으셔도
					됩니다.
				</p>
			</div>
		);
	}
	if (props.payment === "paid") {
		return (
			<div className="ob-bubble-agent">
				<p className="type-body2 font-medium">입금이 확인되었어요.</p>
			</div>
		);
	}
	if (props.payment === "unpaid" && props.amount !== null) {
		return <UnpaidAccountCard account={props.account} amount={props.amount} />;
	}
	return null;
}

function ReceiptTurnPair({ item }: { item: ChatReceiptItem }) {
	return (
		<div className="space-y-2.5">
			<div className="ob-msg-agent">
				<div className="ob-msg-agent-avatar">
					<AgentAvatar mood="idle" size="sm" />
				</div>
				<div className="ob-msg-agent-body">
					<div className="ob-bubble-agent">
						<p className="type-body2 font-medium">{item.label}</p>
					</div>
				</div>
			</div>
			<div className="flex justify-end">
				<div className="ob-bubble-user">
					<span className="[overflow-wrap:anywhere] whitespace-pre-line">
						{item.value}
					</span>
				</div>
			</div>
		</div>
	);
}

function ReceiptWelcome(props: { formTitle: string; submittedAt: ReactNode }) {
	return (
		<>
			<div className="ob-welcome flex flex-col items-center gap-3 pt-2 pb-4 text-center">
				<AgentAvatar mood="done" size="lg" />
				<div className="space-y-1">
					<p className="text-muted-foreground type-caption1 font-semibold">
						{props.formTitle}
					</p>
					<h1 className="type-title3 font-bold">신청 내역</h1>
					<p className="text-faint-foreground type-caption1 tabular-nums">
						신청일시 {props.submittedAt}
					</p>
				</div>
			</div>
			<div className="ob-msg-agent">
				<div className="ob-msg-agent-avatar">
					<AgentAvatar mood="done" size="sm" />
				</div>
				<div className="ob-msg-agent-body">
					<div className="ob-bubble-agent">
						<p className="type-body2">
							{props.formTitle} 신청이 접수되었어요. 작성하신 내용을 정리해
							둘게요.
						</p>
					</div>
				</div>
			</div>
		</>
	);
}

function ReceiptThread(props: {
	account: string | null;
	amount: number | null;
	editAction?: ReactNode;
	exemption: string | null;
	formTitle: string;
	items: readonly ChatReceiptItem[];
	payment: PaymentState | null;
	submittedAt: ReactNode;
}) {
	return (
		<div
			aria-label="신청 내역 대화"
			className="ob-thread flex-1 space-y-5 pt-4 pb-8"
			role="log"
		>
			<ReceiptWelcome
				formTitle={props.formTitle}
				submittedAt={props.submittedAt}
			/>
			{props.items.map((item, index) => (
				<ReceiptTurnPair item={item} key={`${index}:${item.label}`} />
			))}
			<div className="ob-msg-agent">
				<div className="ob-msg-agent-avatar">
					<AgentAvatar mood="done" size="sm" />
				</div>
				<div className="ob-msg-agent-body space-y-3">
					<PaymentSummaryBubble
						account={props.account}
						amount={props.amount}
						exemption={props.exemption}
						payment={props.payment}
					/>
					{props.editAction}
					<VenueDirections variant="card" />
				</div>
			</div>
		</div>
	);
}

/**
 * 접수된 신청 내역을 채팅방처럼 보여주는 화면.
 * 작성 화면(ChatView)과 같은 플로팅 헤더·왼쪽 밀어내기 서랍·대화 말풍선 레이아웃을 공유한다.
 */
export function ChatReceiptView(props: ChatReceiptViewProps) {
	const [drawerOpen, setDrawerOpen] = useState(false);
	const payment =
		props.amount === null ? null : paymentStateOf(props.amount, props.paid);
	return (
		<div className="ob-chat-shell">
			<ReceiptHeader
				assistantName={props.assistantName}
				drawerOpen={drawerOpen}
				formTitle={props.formTitle}
				onOpenDrawer={() => setDrawerOpen(true)}
				payment={payment}
				pushAction={props.pushAction}
			/>
			<ReceiptDrawer
				assistantName={props.assistantName}
				currentSubmissionId={props.currentSubmissionId}
				formTitle={props.formTitle}
				githubUrl={props.githubUrl}
				onGoForm={props.onGoForm}
				onGoHome={props.onGoHome}
				onOpenChange={setDrawerOpen}
				onOpenLookup={props.onOpenLookup}
				onSelectSubmission={props.onSelectSubmission}
				open={drawerOpen}
				submissions={props.submissions}
			/>
			<ReceiptThread
				account={props.account}
				amount={props.amount}
				editAction={props.editAction}
				exemption={props.exemption}
				formTitle={props.formTitle}
				items={props.items}
				payment={payment}
				submittedAt={props.submittedAt}
			/>
		</div>
	);
}
