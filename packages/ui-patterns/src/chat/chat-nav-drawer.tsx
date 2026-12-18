import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { ConversationState } from "@jwc/form-core/logic/conversation";
import { Badge } from "@jwc/ui/components/badge";
import { RotateCcw } from "lucide-react";
import { useState } from "react";

import { ResetConfirmDialog } from "./chat-drawer-rooms";
import type { ChatSubmissionRoom } from "./chat-drawer-rooms";
import { ChatShellDrawer } from "./chat-shell-chrome";

interface ChatNavDrawerProps {
	assistantName: string;
	conversation: ConversationState;
	definition: FormDefinition;
	githubUrl?: string;
	hasSavedDraft?: boolean;
	isEditingSubmission?: boolean;
	onOpenChange: (open: boolean) => void;
	onOpenLookup?: () => void;
	onReset?: () => void;
	onSelectSubmission?: (submissionId: string) => void;
	open: boolean;
	submissions?: readonly ChatSubmissionRoom[];
}

function ResetDrawerAction({ onClick }: { onClick: () => void }) {
	return (
		<button
			className="ob-drawer-item text-muted-foreground hover:text-destructive focus-visible:ring-ring-halo type-caption1 flex w-full items-center gap-2 rounded-full px-3.5 py-2 font-medium focus-visible:ring-3 focus-visible:outline-none"
			onClick={onClick}
			type="button"
		>
			<RotateCcw
				aria-hidden="true"
				className="size-3.5 shrink-0"
				strokeWidth={2}
			/>
			<span>처음부터 다시</span>
		</button>
	);
}

/** 왼쪽 내비게이션 서랍. 열리면 대화 화면이 함께 오른쪽으로 밀린다(push): 내 신청 내역 · 길찾기 · GitHub */
export function ChatNavDrawer(props: ChatNavDrawerProps) {
	const [confirmResetOpen, setConfirmResetOpen] = useState(false);
	const isEditingSubmission = Boolean(props.isEditingSubmission);
	const canReset =
		props.conversation.answeredTurns.length > 0 ||
		Boolean(props.hasSavedDraft) ||
		isEditingSubmission;
	const showReset = canReset && Boolean(props.onReset);
	return (
		<>
			<ChatShellDrawer
				assistantName={props.assistantName}
				badge={
					isEditingSubmission ? (
						<Badge className="shrink-0 rounded-full" variant="outline">
							수정 중
						</Badge>
					) : undefined
				}
				footerAction={
					showReset ? (
						<ResetDrawerAction onClick={() => setConfirmResetOpen(true)} />
					) : undefined
				}
				formTitle={props.definition.title}
				githubUrl={props.githubUrl}
				mood={props.conversation.stage.kind === "review" ? "done" : "listening"}
				onOpenChange={props.onOpenChange}
				onOpenLookup={props.onOpenLookup}
				onSelectSubmission={props.onSelectSubmission}
				open={props.open}
				submissions={props.submissions}
			/>
			{props.onReset && (
				<ResetConfirmDialog
					answeredCount={props.conversation.answeredTurns.length}
					isEditingSubmission={isEditingSubmission}
					onConfirm={() => {
						setConfirmResetOpen(false);
						props.onReset?.();
						props.onOpenChange(false);
					}}
					onOpenChange={setConfirmResetOpen}
					open={confirmResetOpen}
				/>
			)}
		</>
	);
}
