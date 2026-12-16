import type { FieldDef } from "@jwc/form-core/definition/fields";
import { formatFieldValue } from "@jwc/form-core/field-types/values";
import type {
	ConversationProgress,
	ConversationTurn,
} from "@jwc/form-core/logic/conversation";
import { Badge } from "@jwc/ui/components/badge";
import { Button } from "@jwc/ui/components/button";
import { Separator } from "@jwc/ui/components/separator";
import { Pencil } from "lucide-react";

import { AgentAvatar, TypingDots } from "./agent-avatar";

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

/** 다중 페이지 구역 전환 표시 (OpenBot ui-marker 스타일, @jwc/ui Separator 기반) */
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
	assistantName: string;
	field: FieldDef;
	isEditing?: boolean;
	showAuthor?: boolean;
	active?: boolean;
	progress?: ConversationProgress;
	responding?: boolean;
}

function QuestionBubbleBox({
	field,
	responding,
}: {
	field: FieldDef;
	responding: boolean;
}) {
	return (
		<div
			className="ob-bubble-agent"
			data-responding={responding ? "true" : undefined}
		>
			{responding && <TypingDots />}
			<div className="ob-bubble-content">
				<p className="type-body2 font-medium [overflow-wrap:anywhere]">
					{field.label}
					{field.required && (
						<span aria-label="필수" className="text-destructive ml-0.5">
							*
						</span>
					)}
				</p>
				{field.description && (
					<p className="text-muted-foreground type-label2 mt-1 whitespace-pre-line">
						{field.description}
					</p>
				)}
			</div>
		</div>
	);
}

/** OpenBot 2열 하단 정렬 아바타 + 말풍선 (에이전트 질문) */
export function AgentQuestionBubble({
	assistantName,
	field,
	isEditing = false,
	showAuthor = true,
	active = false,
	progress,
	responding = false,
}: AgentQuestionBubbleProps) {
	return (
		<div className="ob-msg-agent">
			{showAuthor && (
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
			)}
			<div className="ob-msg-agent-avatar">
				<AgentAvatar
					mood={active ? "listening" : "idle"}
					progress={active ? progress : undefined}
					size="sm"
				/>
			</div>
			<div className="ob-msg-agent-body">
				<QuestionBubbleBox field={field} responding={responding} />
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
			<div className="ob-msg-agent-name">
				<span className="text-muted-foreground type-caption1">
					{assistantName}
				</span>
			</div>
			<div className="ob-msg-agent-avatar">
				<AgentAvatar mood="idle" size="sm" />
			</div>
			<div className="ob-msg-agent-body">
				<div className="ob-bubble-statement">
					<p className="text-info-ink type-label1 font-semibold">
						{field.label}
					</p>
					{field.description && (
						<p className="text-foreground type-label2 mt-1 whitespace-pre-line">
							{field.description}
						</p>
					)}
				</div>
			</div>
		</div>
	);
}

/** OpenBot 반전 고대비 사용자 말풍선 + 호버/터치 수정 마이크로 액션 (@jwc/ui Button 기반) */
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
					<span className="type-body2 font-medium [overflow-wrap:anywhere] whitespace-pre-line">
						{displayText}
					</span>
				</Button>
			</div>
		</div>
	);
}
