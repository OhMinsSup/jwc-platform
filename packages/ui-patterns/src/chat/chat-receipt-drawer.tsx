import type { PaymentState } from "@jwc/form-core/payment";
import { Badge } from "@jwc/ui/components/badge";
import { FileText, MessageSquare } from "lucide-react";
import type { ReactNode } from "react";

import { StatusBadge } from "../components/status-badge";
import type { ChatSubmissionRoom } from "./chat-drawer-rooms";
import { ChatShellDrawer, ChatShellHeader } from "./chat-shell-chrome";

const PAYMENT_BADGE: Record<
	PaymentState,
	{ label: string; tone: "positive" | "cautionary" | "brand" }
> = {
	paid: { label: "입금 확인", tone: "positive" },
	unpaid: { label: "입금 대기", tone: "cautionary" },
	free: { label: "회비 면제", tone: "brand" },
};

export function ReceiptHeader(props: {
	assistantName: string;
	drawerOpen?: boolean;
	formTitle: string;
	onOpenDrawer: () => void;
	payment: PaymentState | null;
	pushAction?: ReactNode;
}) {
	return (
		<ChatShellHeader
			assistantName={props.assistantName}
			drawerOpen={props.drawerOpen}
			formTitle={props.formTitle}
			mood="done"
			onOpenDrawer={props.onOpenDrawer}
			statusSlot={
				<>
					{props.payment && (
						<StatusBadge
							className="shrink-0"
							{...PAYMENT_BADGE[props.payment]}
						/>
					)}
					{props.pushAction}
				</>
			}
		/>
	);
}

function ReceiptQuickNav(props: {
	onGoForm?: () => void;
	onGoHome?: () => void;
}) {
	if (!props.onGoHome && !props.onGoForm) {
		return null;
	}
	return (
		<nav aria-label="바로가기" className="grid grid-cols-2 gap-2">
			{props.onGoHome && (
				<button
					className="ob-drawer-pill-btn focus-visible:ring-ring flex h-9 items-center justify-center gap-1.5 rounded-full px-3 font-medium focus-visible:ring-2 focus-visible:outline-none"
					onClick={props.onGoHome}
					type="button"
				>
					<FileText aria-hidden="true" className="size-3.5 shrink-0" />
					<span className="type-caption1 truncate">신청서 목록</span>
				</button>
			)}
			{props.onGoForm && (
				<button
					className="ob-drawer-pill-btn focus-visible:ring-ring flex h-9 items-center justify-center gap-1.5 rounded-full px-3 font-medium focus-visible:ring-2 focus-visible:outline-none"
					onClick={props.onGoForm}
					type="button"
				>
					<MessageSquare aria-hidden="true" className="size-3.5 shrink-0" />
					<span className="type-caption1 truncate">신청서 열기</span>
				</button>
			)}
		</nav>
	);
}

interface ReceiptDrawerProps {
	assistantName: string;
	currentSubmissionId: string;
	formTitle: string;
	githubUrl?: string;
	onGoForm?: () => void;
	onGoHome?: () => void;
	onOpenChange: (open: boolean) => void;
	onOpenLookup?: () => void;
	onSelectSubmission?: (submissionId: string) => void;
	open: boolean;
	submissions?: readonly ChatSubmissionRoom[];
}

export function ReceiptDrawer(props: ReceiptDrawerProps) {
	const closeAfter = (action?: () => void) =>
		action
			? () => {
					action();
					props.onOpenChange(false);
				}
			: undefined;
	return (
		<ChatShellDrawer
			activeSubmissionId={props.currentSubmissionId}
			assistantName={props.assistantName}
			badge={
				<Badge className="shrink-0 rounded-full" variant="secondary">
					접수 완료
				</Badge>
			}
			formTitle={props.formTitle}
			githubUrl={props.githubUrl}
			mood="done"
			onOpenChange={props.onOpenChange}
			onOpenLookup={props.onOpenLookup}
			onSelectSubmission={props.onSelectSubmission}
			open={props.open}
			submissions={props.submissions}
			topSlot={
				<ReceiptQuickNav
					onGoForm={closeAfter(props.onGoForm)}
					onGoHome={closeAfter(props.onGoHome)}
				/>
			}
		/>
	);
}
