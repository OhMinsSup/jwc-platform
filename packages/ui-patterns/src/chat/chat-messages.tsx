import type { FieldDef } from "@jwc/form-core/definition/fields";
import { formatFieldValue } from "@jwc/form-core/field-types/values";
import type {
	ConversationProgress,
	ConversationTurn,
} from "@jwc/form-core/logic/conversation";
import { Button } from "@jwc/ui/components/button";
import { Separator } from "@jwc/ui/components/separator";
import { Pencil } from "lucide-react";

import { AgentAvatar, TypingDots } from "./agent-avatar";
import {
	AgentAuthorRow,
	AgentIntroBubble,
	useFieldPromptSequence,
} from "./chat-prompt-parts";
import { formatAgentIntroLines } from "./chat-prompt-text";
import { TypedText } from "./typewriter";
import type { TypewriterSequenceState } from "./typewriter";

/** 대화 오프닝: 대형 스쿼클 아바타 + 신청서 제목(공개 라우트 유일 h1) + 인사 문구 */
export function WelcomePitch({
	asHeading = false,
	assistantName,
	formTitle,
	message,
}: {
	asHeading?: boolean;
	assistantName: string;
	formTitle: string;
	message: string;
}) {
	return (
		<div className="ob-welcome">
			<AgentAvatar mood="listening" size="lg" />
			<div className="min-w-0 space-y-1">
				{asHeading ? (
					<h1 className="type-headline2 font-bold [overflow-wrap:anywhere]">
						{formTitle}
					</h1>
				) : (
					<p className="type-headline2 font-bold [overflow-wrap:anywhere]">
						{formTitle}
					</p>
				)}
				<p className="text-muted-foreground type-caption1 font-medium">
					{assistantName}
				</p>
				<p className="text-muted-foreground type-body2 max-w-md pt-0.5 text-balance [overflow-wrap:anywhere] whitespace-pre-line">
					{message}
				</p>
			</div>
		</div>
	);
}

/** 다중 페이지 구역 전환 표시 (@jwc/ui Separator 기반) */
export function PageDivider({ title }: { title: string }) {
	return (
		<div className="ob-turn-enter flex items-center gap-3 py-1">
			<Separator className="flex-1" decorative />
			<span className="text-faint-foreground type-caption1 font-medium">
				{title}
			</span>
			<Separator className="flex-1" decorative />
		</div>
	);
}

interface AgentQuestionBubbleProps {
	active?: boolean;
	assistantName: string;
	field: FieldDef;
	isEditing?: boolean;
	progress?: ConversationProgress;
	responding?: boolean;
	showAuthor?: boolean;
}

function titleBubbleAttrs(
	active: boolean,
	responding: boolean,
	seq: TypewriterSequenceState,
	withIntro: boolean,
) {
	const standalone = !withIntro;
	return {
		"data-pending":
			withIntro && active && !seq.secondStarted ? "true" : undefined,
		"data-responding": standalone && responding ? "true" : undefined,
		"data-streamed": "true",
		"data-thinking": standalone && seq.thinking ? "true" : undefined,
	};
}

function TitleBubble({
	active,
	field,
	responding,
	seq,
	withIntro,
}: {
	active: boolean;
	field: FieldDef;
	responding: boolean;
	seq: TypewriterSequenceState;
	withIntro: boolean;
}) {
	const showDots = !withIntro && responding;
	const showRequired = field.required && (seq.secondDone || !active);
	return (
		<div
			className="ob-bubble-agent ob-bubble-title"
			{...titleBubbleAttrs(active, responding, seq, withIntro)}
		>
			{showDots && <TypingDots live={seq.thinking} />}
			<p className="ob-bubble-content type-body2 font-semibold [overflow-wrap:anywhere]">
				<TypedText
					text={field.label}
					typing={seq.secondTyping}
					visible={seq.secondVisible}
				/>
				{showRequired && (
					<span aria-label="필수" className="text-destructive ml-0.5">
						*
					</span>
				)}
			</p>
		</div>
	);
}

/** 2열 하단 정렬 아바타 + 설명→타이틀 순차 말풍선 (에이전트 질문) */
export function AgentQuestionBubble(props: AgentQuestionBubbleProps) {
	const active = Boolean(props.active);
	const responding = Boolean(props.responding);
	const { intro, seq } = useFieldPromptSequence(
		props.field,
		active,
		responding,
	);
	const withIntro = intro.length > 0;
	return (
		<div className="ob-msg-agent">
			{props.showAuthor !== false && (
				<AgentAuthorRow
					assistantName={props.assistantName}
					isEditing={Boolean(props.isEditing)}
				/>
			)}
			<div className="ob-msg-agent-avatar">
				<AgentAvatar
					mood={active ? "listening" : "idle"}
					progress={active ? props.progress : undefined}
					size="sm"
				/>
			</div>
			<div className="ob-msg-agent-body ob-msg-agent-stack">
				{withIntro && (
					<AgentIntroBubble intro={intro} responding={responding} seq={seq} />
				)}
				<TitleBubble
					active={active}
					field={props.field}
					responding={responding}
					seq={seq}
					withIntro={withIntro}
				/>
			</div>
		</div>
	);
}

/** 안내문(statement) 전용 에이전트 말풍선 */
export function StatementBubble({
	assistantName,
	field,
}: {
	assistantName: string;
	field: FieldDef;
}) {
	return (
		<div className="ob-msg-agent">
			<AgentAuthorRow assistantName={assistantName} />
			<div className="ob-msg-agent-avatar">
				<AgentAvatar mood="idle" size="sm" />
			</div>
			<div className="ob-msg-agent-body">
				<div className="ob-bubble-statement">
					<p className="text-info-ink type-label1 font-semibold">
						{field.label}
					</p>
					{field.description && (
						<p className="text-foreground type-label2 mt-1 leading-relaxed whitespace-pre-line">
							{formatAgentIntroLines(field.description)}
						</p>
					)}
				</div>
			</div>
		</div>
	);
}

/** 반전 고대비 사용자 말풍선 + 호버/터치 수정 마이크로 액션 (@jwc/ui Button 기반) */
export function UserAnswerBubble({
	turn,
	onEdit,
}: {
	turn: Extract<ConversationTurn, { kind: "answered" }>;
	onEdit: (fieldId: string) => void;
}) {
	const skipped = turn.skipped || turn.value === undefined;
	const displayText =
		turn.skipped || turn.value === undefined
			? "건너뜀"
			: formatFieldValue(turn.field, turn.value);

	return (
		<div className="ob-msg-user">
			<div className="ob-msg-user-shell">
				<Button
					aria-label={`${turn.field.label} 답변 수정`}
					className="ob-msg-action rounded-full"
					onClick={() => onEdit(turn.field.id)}
					size="icon-xs"
					title="답변 수정"
					type="button"
					variant="ghost"
				>
					<Pencil aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
				</Button>
				<Button
					className="ob-bubble-user h-auto font-normal whitespace-normal"
					data-skipped={skipped ? "true" : undefined}
					onClick={() => onEdit(turn.field.id)}
					type="button"
					variant="ghost"
				>
					<span
						className={
							skipped
								? "type-body2 font-medium [overflow-wrap:anywhere] whitespace-pre-line"
								: "ph-mask type-body2 font-medium [overflow-wrap:anywhere] whitespace-pre-line"
						}
					>
						{displayText}
					</span>
				</Button>
			</div>
		</div>
	);
}
