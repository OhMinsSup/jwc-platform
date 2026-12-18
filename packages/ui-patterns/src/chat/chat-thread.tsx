import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { FormLayout } from "@jwc/form-core/definition/layout";
import type {
	ConversationProgress,
	ConversationStage,
	ConversationTurn,
	resolveConversation,
} from "@jwc/form-core/logic/conversation";

import type { FormSubmitUiState } from "../form/step-parts";
import { isTextComposerField } from "./chat-composer";
import {
	AgentQuestionBubble,
	PageDivider,
	StatementBubble,
	UserAnswerBubble,
	WelcomePitch,
} from "./chat-messages";
import { ChatReplyPanel } from "./chat-reply-panel";
import { ChatReviewTurn } from "./chat-review-turn";
import { defaultWelcome } from "./chat-session";
import type { ChatPendingBinding, useChatSession } from "./chat-session";
import { useTurnScrollRef } from "./use-turn-scroll-ref";

export interface ChatThreadProps {
	asHeading: boolean;
	assistantName: string;
	conversation: ReturnType<typeof resolveConversation>;
	definition: FormDefinition;
	layout: FormLayout;
	onSubmit: (
		answers: Answers,
		onFieldError: (fieldId: string, message: string) => void,
	) => Promise<void> | void;
	pending?: ChatPendingBinding;
	preview: boolean;
	session: ReturnType<typeof useChatSession>;
	submitState: FormSubmitUiState;
}

function TranscriptItem({
	assistantName,
	showPageDivider,
	turn,
	onEdit,
}: {
	assistantName: string;
	showPageDivider: boolean;
	turn: ConversationTurn;
	onEdit: (fieldId: string) => void;
}) {
	return (
		<div className="space-y-3">
			{showPageDivider && turn.isNewPage && (
				<PageDivider title={turn.pageTitle} />
			)}
			{turn.kind === "statement" ? (
				<StatementBubble assistantName={assistantName} field={turn.field} />
			) : (
				<>
					<AgentQuestionBubble
						assistantName={assistantName}
						field={turn.field}
					/>
					<UserAnswerBubble onEdit={onEdit} turn={turn} />
				</>
			)}
		</div>
	);
}

interface ActiveQuestionTurnProps {
	answers: Answers;
	assistantName: string;
	pending?: ChatPendingBinding;
	progress: ConversationProgress;
	session: ReturnType<typeof useChatSession>;
	showPageDivider: boolean;
	stage: Extract<ConversationStage, { kind: "question" }>;
}

function ActiveQuestionTurn(props: ActiveQuestionTurnProps) {
	const { answers, assistantName, pending, progress, session, stage } = props;
	const { field } = stage;
	const initialValue = answers[field.id] ?? pending?.value[field.id];
	const handleDraftChange =
		!stage.isEditing && pending
			? (next: AnswerValue | undefined) => pending.onChange(field.id, next)
			: undefined;
	return (
		<div className="space-y-3">
			{props.showPageDivider && stage.isNewPage && (
				<PageDivider title={stage.pageTitle} />
			)}
			{isTextComposerField(field) ? (
				<AgentQuestionBubble
					active
					assistantName={assistantName}
					field={field}
					isEditing={stage.isEditing}
					progress={progress}
					responding={session.hasInteracted}
				/>
			) : (
				<ChatReplyPanel
					assistantName={assistantName}
					error={session.error}
					field={field}
					initialValue={initialValue}
					isEditing={stage.isEditing}
					key={`${field.id}:${session.resetVersion}`}
					onCancelEdit={() => session.cancelEdit()}
					onClearError={() => session.clearError()}
					onDraftChange={handleDraftChange}
					onSkip={() => session.skipField(field)}
					onSubmitValue={(value) => session.commitAnswer(field, value)}
					progress={progress}
					questionIndex={stage.questionIndex}
					responding={session.hasInteracted}
				/>
			)}
		</div>
	);
}

function StageTurn(props: ChatThreadProps & { showPageDividers: boolean }) {
	const { assistantName, conversation, definition, pending, preview, session } =
		props;
	if (conversation.stage.kind === "question") {
		return (
			<ActiveQuestionTurn
				answers={conversation.answers}
				assistantName={assistantName}
				pending={pending}
				progress={conversation.progress}
				session={session}
				showPageDivider={props.showPageDividers}
				stage={conversation.stage}
			/>
		);
	}
	return (
		<ChatReviewTurn
			assistantName={assistantName}
			onEditPage={(pageId) => {
				const target = conversation.visiblePages.find((p) => p.id === pageId);
				if (target?.firstFieldId) {
					session.startEdit(target.firstFieldId);
				}
			}}
			onSubmit={() =>
				props.onSubmit(conversation.answers, (fieldId, message) =>
					session.startEdit(fieldId, message),
				)
			}
			preview={preview}
			progress={conversation.progress}
			responding={session.hasInteracted}
			review={{
				definition,
				layout: props.layout,
				visibility: conversation.visibility,
			}}
			submitState={props.submitState}
		/>
	);
}

export function ChatThread(props: ChatThreadProps) {
	const { assistantName, conversation, definition, session } = props;
	const showPageDividers = definition.pages.length > 1;
	const { stage } = conversation;
	const stageKey =
		stage.kind === "question"
			? `${stage.field.id}:${stage.isEditing}`
			: "review";
	const activeTurnRef = useTurnScrollRef();

	return (
		<div
			aria-label="대화 내용"
			aria-live="polite"
			className="ob-thread flex-1 space-y-5 pt-4 pb-8"
			role="log"
		>
			<WelcomePitch
				asHeading={props.asHeading}
				assistantName={assistantName}
				formTitle={definition.title}
				message={defaultWelcome(definition)}
			/>
			{conversation.transcript.map((turn) => (
				<TranscriptItem
					assistantName={assistantName}
					key={turn.field.id}
					onEdit={(fieldId) => session.startEdit(fieldId)}
					showPageDivider={showPageDividers}
					turn={turn}
				/>
			))}
			<div className="ob-turn-enter" key={stageKey} ref={activeTurnRef}>
				<StageTurn {...props} showPageDividers={showPageDividers} />
			</div>
		</div>
	);
}
