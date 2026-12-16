import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { ConversationState } from "@jwc/form-core/logic/conversation";
import { Button } from "@jwc/ui/components/button";
import { ProgressRing } from "@jwc/ui/components/progress";
import { Check, Equal, Sparkles } from "lucide-react";
import { useState } from "react";

import { AgentAvatar } from "./agent-avatar";
import { ChatAgentHub } from "./chat-agent-hub";
import { ChatNavDrawer } from "./chat-nav-drawer";

interface ChatHeaderProps {
	assistantName: string;
	conversation: ConversationState;
	definition: FormDefinition;
	onEditField: (fieldId: string) => void;
	onReset?: () => void;
}

function HeaderAgentPill({
	assistantName,
	done,
	formTitle,
	onOpenHub,
}: {
	assistantName: string;
	done: boolean;
	formTitle: string;
	onOpenHub: () => void;
}) {
	return (
		<div className="flex min-w-0 items-center gap-2.5">
			<AgentAvatar mood={done ? "done" : "listening"} size="md" />
			<Button
				aria-label={`${assistantName} 정보 및 진행 현황 열기`}
				className="ob-agent-pill h-9 max-w-full min-w-0 rounded-full px-3.5"
				onClick={onOpenHub}
				type="button"
				variant="ghost"
			>
				<span className="type-label1 truncate font-semibold">
					{assistantName}
				</span>
				<span className="ob-header-subtitle text-muted-foreground type-caption1 truncate font-normal">
					· {formTitle}
				</span>
			</Button>
		</div>
	);
}

function ProgressHubButton({
	completed,
	done,
	onOpenHub,
	total,
}: {
	completed: number;
	done: boolean;
	onOpenHub: () => void;
	total: number;
}) {
	return (
		<Button
			aria-label={`진행 현황 (${completed}/${total})`}
			className="ob-header-circle ob-header-circle-progress size-10 rounded-full p-0"
			onClick={onOpenHub}
			size="icon"
			type="button"
			variant="ghost"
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
		</Button>
	);
}

function HeaderActionButtons({
	completed,
	done,
	onOpenDrawer,
	onOpenHub,
	total,
}: {
	completed: number;
	done: boolean;
	onOpenDrawer: () => void;
	onOpenHub: () => void;
	total: number;
}) {
	return (
		<div className="flex shrink-0 items-center gap-2">
			<ProgressHubButton
				completed={completed}
				done={done}
				onOpenHub={onOpenHub}
				total={total}
			/>
			<Button
				aria-label="대화 메뉴 열기"
				className="ob-header-circle size-10 rounded-full p-0"
				onClick={onOpenDrawer}
				size="icon"
				type="button"
				variant="ghost"
			>
				<Equal aria-hidden="true" className="size-4" strokeWidth={2} />
			</Button>
		</div>
	);
}

type HeaderOverlay = "none" | "drawer" | "hub";

/**
 * Naver Bird 스타일 플로팅 대화 헤더.
 * 좌측: 스쿼클 에이전트 아바타 + 에이전트 이름 필 버튼(허브 열기)
 * 우측: 진행 링 상태 원형 버튼(허브 열기) + 2줄 메뉴 원형 버튼(좌측 드로어 열기)
 */
export function ChatHeader(props: ChatHeaderProps) {
	const { assistantName, conversation, definition } = props;
	const [overlay, setOverlay] = useState<HeaderOverlay>("none");
	const done = conversation.stage.kind === "review";
	return (
		<>
			<header className="ob-header">
				<div className="ob-header-inner flex h-14 items-center justify-between gap-2">
					<HeaderAgentPill
						assistantName={assistantName}
						done={done}
						formTitle={definition.title}
						onOpenHub={() => setOverlay("hub")}
					/>
					<HeaderActionButtons
						completed={conversation.progress.completed}
						done={done}
						onOpenDrawer={() => setOverlay("drawer")}
						onOpenHub={() => setOverlay("hub")}
						total={conversation.progress.total}
					/>
				</div>
			</header>
			{overlay !== "hub" && (
				<ChatNavDrawer
					{...props}
					onOpenChange={(open) => setOverlay(open ? "drawer" : "none")}
					onOpenHub={() => setOverlay("hub")}
					open={overlay === "drawer"}
				/>
			)}
			<ChatAgentHub
				assistantName={assistantName}
				conversation={conversation}
				definition={definition}
				onOpenChange={(open) => setOverlay(open ? "hub" : "none")}
				onReset={props.onReset}
				open={overlay === "hub"}
			/>
		</>
	);
}
