import type { FieldDef } from "@jwc/form-core/definition/fields";
import type { ConversationProgress } from "@jwc/form-core/logic/conversation";
import { Badge } from "@jwc/ui/components/badge";
import { Button } from "@jwc/ui/components/button";
import { ArrowUp } from "lucide-react";
import type { ReactNode } from "react";

import { AgentAvatar, TypingDots } from "./agent-avatar";
import { agentIntroFor } from "./chat-prompt-text";
import { TypedText, useTypewriterSequence } from "./typewriter";
import type { TypewriterSequenceState } from "./typewriter";

const MAX_PROGRESS_DOTS = 10;
const THINKING_DELAY_MS = 240;

function dotState(
	index: number,
	currentIndex: number,
): "done" | "current" | "next" {
	if (index < currentIndex) {
		return "done";
	}
	return index === currentIndex ? "current" : "next";
}

/** 질문의 설명 → 타이틀 순차 타이핑 상태 */
export function useFieldPromptSequence(
	field: FieldDef,
	active: boolean,
	responding: boolean,
): { intro: string; seq: TypewriterSequenceState } {
	const intro = agentIntroFor(field);
	const seq = useTypewriterSequence(intro, field.label, {
		active,
		initialDelayMs: active && responding ? THINKING_DELAY_MS : 0,
	});
	return { intro, seq };
}

export function AgentAuthorRow({
	assistantName,
	isEditing = false,
}: {
	assistantName: string;
	isEditing?: boolean;
}) {
	return (
		<div className="ob-msg-agent-name flex items-center gap-2">
			<span className="text-muted-foreground type-caption1">
				{assistantName}
			</span>
			{isEditing && (
				<Badge className="type-caption2 h-5 rounded-full px-2">
					답변 수정 중
				</Badge>
			)}
		</div>
	);
}

export function AgentIntroBubble({
	intro,
	responding,
	seq,
}: {
	intro: string;
	responding: boolean;
	seq: TypewriterSequenceState;
}) {
	return (
		<div
			className="ob-bubble-agent ob-bubble-intro"
			data-responding={responding ? "true" : undefined}
			data-streamed="true"
			data-thinking={seq.thinking ? "true" : undefined}
		>
			{responding && <TypingDots live={seq.thinking} />}
			<p className="ob-bubble-content text-muted-foreground type-label2 leading-relaxed whitespace-pre-line">
				<TypedText
					text={intro}
					typing={seq.firstTyping}
					visible={seq.firstVisible}
				/>
			</p>
		</div>
	);
}

function promptCardAttrs(hasIntro: boolean, seq: TypewriterSequenceState) {
	return {
		"data-body-ready": seq.secondDone ? "true" : "false",
		"data-pending": hasIntro && !seq.secondStarted ? "true" : undefined,
		"data-streamed": "true",
	};
}

export function PromptAgentShell({
	assistantName,
	intro,
	isEditing,
	progress,
	responding = false,
	seq,
	children,
}: {
	assistantName: string;
	intro: string;
	isEditing: boolean;
	progress: ConversationProgress;
	responding?: boolean;
	seq: TypewriterSequenceState;
	children: ReactNode;
}) {
	const hasIntro = intro.length > 0;
	return (
		<div className="ob-msg-agent">
			<AgentAuthorRow assistantName={assistantName} isEditing={isEditing} />
			<div className="ob-msg-agent-avatar">
				<AgentAvatar mood="listening" progress={progress} size="sm" />
			</div>
			<div className="ob-msg-agent-body ob-msg-agent-stack">
				{hasIntro && (
					<AgentIntroBubble intro={intro} responding={responding} seq={seq} />
				)}
				<div className="ob-prompt-card" {...promptCardAttrs(hasIntro, seq)}>
					{children}
				</div>
			</div>
		</div>
	);
}

export function PromptCardHeader({
	field,
	seq,
}: {
	field: FieldDef;
	seq: TypewriterSequenceState;
}) {
	return (
		<header className="ob-prompt-header space-y-1 px-2.5 pb-2.5">
			<div className="ob-bubble-content space-y-1">
				<p className="type-body1 font-semibold [overflow-wrap:anywhere]">
					<TypedText
						text={field.label}
						typing={seq.secondTyping}
						visible={seq.secondVisible}
					/>
					{field.required && seq.secondDone && (
						<span aria-label="필수" className="text-destructive ml-0.5">
							*
						</span>
					)}
				</p>
			</div>
		</header>
	);
}

function PromptProgressDots({
	progress,
	questionIndex,
}: {
	progress: ConversationProgress;
	questionIndex: number;
}) {
	if (progress.total <= 1) {
		return null;
	}
	const currentIndex = Math.min(questionIndex, progress.total - 1);
	const showDots = progress.total <= MAX_PROGRESS_DOTS;
	return (
		<div className="flex items-center gap-1.5">
			{showDots &&
				Array.from({ length: progress.total }, (_, index) => (
					<span
						className="ob-dot"
						data-state={dotState(index, currentIndex)}
						key={index}
					/>
				))}
			<span className="text-muted-foreground type-caption1 ml-1 tabular-nums">
				{currentIndex + 1} / {progress.total}
			</span>
		</div>
	);
}

export interface PromptFooterProps {
	confirmLabel?: string;
	isEditing: boolean;
	onCancelEdit: () => void;
	onConfirm?: () => void;
	onSkip: () => void;
	progress: ConversationProgress;
	questionIndex: number;
	required: boolean;
}

export function PromptFooter(props: PromptFooterProps) {
	const { required, isEditing, confirmLabel, onConfirm, onSkip, onCancelEdit } =
		props;
	return (
		<footer className="mt-3 flex flex-wrap items-center justify-between gap-2 px-2 pt-2">
			<PromptProgressDots
				progress={props.progress}
				questionIndex={props.questionIndex}
			/>
			<div className="ml-auto flex items-center gap-1.5">
				{isEditing && (
					<Button
						className="rounded-full"
						onClick={onCancelEdit}
						size="sm"
						type="button"
						variant="ghost"
					>
						수정 취소
					</Button>
				)}
				{!required && (
					<Button
						className="rounded-full"
						onClick={onSkip}
						size="sm"
						type="button"
						variant="secondary"
					>
						건너뛰기
					</Button>
				)}
				{confirmLabel && onConfirm && (
					<Button
						className="rounded-full"
						onClick={onConfirm}
						size="sm"
						type="button"
					>
						<span>{confirmLabel}</span>
						<ArrowUp aria-hidden="true" className="size-3.5" strokeWidth={2} />
					</Button>
				)}
			</div>
		</footer>
	);
}
