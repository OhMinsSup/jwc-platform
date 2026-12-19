import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { ConversationState } from "@jwc/form-core/logic/conversation";
import { ProgressRing } from "@jwc/ui/components/progress";
import { Check, Sparkles } from "lucide-react";
import { useState } from "react";

import type { ChatSubmissionRoom } from "./chat-drawer-rooms";
import { ChatNavDrawer } from "./chat-nav-drawer";
import { ChatShellHeader } from "./chat-shell-chrome";

interface ChatHeaderProps {
	assistantName: string;
	conversation: ConversationState;
	definition: FormDefinition;
	githubUrl?: string;
	hasSavedDraft?: boolean;
	isEditingSubmission?: boolean;
	onOpenLookup?: () => void;
	onReset?: () => void;
	onSelectSubmission?: (submissionId: string) => void;
	submissions?: readonly ChatSubmissionRoom[];
}

function HeaderProgressIndicator({
	completed,
	done,
	total,
}: {
	completed: number;
	done: boolean;
	total: number;
}) {
	return (
		<div
			className="ob-header-progress flex size-10 shrink-0 items-center justify-center rounded-full"
			title={`진행 현황 (${completed}/${total})`}
		>
			<ProgressRing
				ariaLabel="진행률"
				className="size-10"
				max={total}
				value={completed}
			>
				{done ? (
					<Check
						aria-hidden="true"
						className="text-success-ink size-4"
						strokeWidth={2.25}
					/>
				) : (
					<Sparkles
						aria-hidden="true"
						className="text-foreground size-4"
						strokeWidth={1.75}
					/>
				)}
			</ProgressRing>
		</div>
	);
}

/** 플로팅 대화 헤더: 에이전트 배지 · 진행 링 상태 표시 · 좌측 드로어 버튼 */
export function ChatHeader(props: ChatHeaderProps) {
	const { assistantName, conversation, definition } = props;
	const [drawerOpen, setDrawerOpen] = useState(false);
	const done = conversation.stage.kind === "review";
	return (
		<>
			<ChatShellHeader
				assistantName={assistantName}
				drawerOpen={drawerOpen}
				formTitle={definition.title}
				mood={done ? "done" : "listening"}
				onOpenDrawer={() => setDrawerOpen(true)}
				statusSlot={
					<>
						{props.hasSavedDraft && (
							<span className="text-muted-foreground type-caption2 inline-flex shrink-0 items-center gap-1 px-1.5">
								<Check
									aria-hidden="true"
									className="text-success-ink size-3"
									strokeWidth={2.5}
								/>
								<span>임시저장</span>
							</span>
						)}
						<HeaderProgressIndicator
							completed={conversation.progress.completed}
							done={done}
							total={conversation.progress.total}
						/>
					</>
				}
			/>
			<ChatNavDrawer
				{...props}
				onOpenChange={setDrawerOpen}
				open={drawerOpen}
			/>
		</>
	);
}
