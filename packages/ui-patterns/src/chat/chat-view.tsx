import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { formLayout } from "@jwc/form-core/definition/layout";
import type { FormLayout } from "@jwc/form-core/definition/layout";
import { resolveConversation } from "@jwc/form-core/logic/conversation";
import type {
	ConversationProgress,
	ConversationStage,
	ConversationTurn,
} from "@jwc/form-core/logic/conversation";
import { useMemo } from "react";

import type { FormSubmitUiState } from "../form/step-parts";
import { ChatComposer, isTextComposerField } from "./chat-composer";
import type { ChatSubmissionRoom } from "./chat-drawer-rooms";
import { ChatHeader } from "./chat-header";
import {
	AgentQuestionBubble,
	PageDivider,
	StatementBubble,
	UserAnswerBubble,
	WelcomePitch,
} from "./chat-messages";
import { ChatReplyPanel } from "./chat-reply-panel";
import { ChatReviewTurn } from "./chat-review-turn";
import { defaultWelcome, useChatSession } from "./chat-session";
import type { ChatSkippedBinding } from "./chat-session";
import { useTurnScrollRef } from "./use-turn-scroll-ref";

export interface ChatViewProps {
	answers: Answers;
	/** 공개 라우트에서 폼 제목을 유일한 h1으로 렌더링할지 여부 */
	asHeading?: boolean;
	assistantName: string;
	definition: FormDefinition;
	githubUrl?: string;
	isEditingSubmission?: boolean;
	onOpenLookup?: () => void;
	onReset?: () => void;
	onSelectSubmission?: (submissionId: string) => void;
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void;
	onSubmit: (
		answers: Answers,
		onFieldError: (fieldId: string, message: string) => void,
	) => Promise<void> | void;
	preview?: boolean;
	skipped?: ChatSkippedBinding;
	submissions?: readonly ChatSubmissionRoom[];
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

function ActiveQuestionTurn({
	assistantName,
	stage,
	answers,
	progress,
	showPageDivider,
	session,
}: {
	assistantName: string;
	stage: Extract<ConversationStage, { kind: "question" }>;
	answers: Answers;
	progress: ConversationProgress;
	showPageDivider: boolean;
	session: ReturnType<typeof useChatSession>;
}) {
	const isText = isTextComposerField(stage.field);
	return (
		<div className="space-y-3">
			{showPageDivider && stage.isNewPage && (
				<PageDivider title={stage.pageTitle} />
			)}
			{isText ? (
				<AgentQuestionBubble
					active
					assistantName={assistantName}
					field={stage.field}
					isEditing={stage.isEditing}
					progress={progress}
					responding={session.hasInteracted}
				/>
			) : (
				<ChatReplyPanel
					assistantName={assistantName}
					error={session.error}
					field={stage.field}
					initialValue={answers[stage.field.id]}
					isEditing={stage.isEditing}
					key={`${stage.field.id}:${session.resetVersion}`}
					onCancelEdit={() => session.cancelEdit()}
					onClearError={() => session.clearError()}
					onSkip={() => session.skipField(stage.field)}
					onSubmitValue={(value) => session.commitAnswer(stage.field, value)}
					progress={progress}
					questionIndex={stage.questionIndex}
					responding={session.hasInteracted}
				/>
			)}
		</div>
	);
}

interface ChatThreadProps {
	asHeading: boolean;
	assistantName: string;
	conversation: ReturnType<typeof resolveConversation>;
	definition: FormDefinition;
	layout: FormLayout;
	onSubmit: ChatViewProps["onSubmit"];
	preview: boolean;
	session: ReturnType<typeof useChatSession>;
	submitState: FormSubmitUiState;
}

function StageTurn(props: ChatThreadProps & { showPageDividers: boolean }) {
	const { assistantName, conversation, definition, preview, session } = props;
	if (conversation.stage.kind === "question") {
		return (
			<ActiveQuestionTurn
				answers={conversation.answers}
				assistantName={assistantName}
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

function ChatThread(props: ChatThreadProps) {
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

function ActiveComposer({
	answers,
	session,
	stage,
}: {
	answers: Answers;
	session: ReturnType<typeof useChatSession>;
	stage: ConversationStage;
}) {
	if (stage.kind !== "question" || !isTextComposerField(stage.field)) {
		return null;
	}
	const { field, isEditing } = stage;
	return (
		// 입력 바는 텍스트 질문이 이어지는 동안 그대로 두고 안쪽 입력만 질문마다 바꾼다 (바가 매번 다시 나타나며 깜빡이지 않게)
		<div className="ob-composer-dock">
			<ChatComposer
				error={session.error}
				field={field}
				initialValue={answers[field.id]}
				isEditing={isEditing}
				key={`${field.id}:${session.resetVersion}`}
				onCancelEdit={() => session.cancelEdit()}
				onClearError={() => session.clearError()}
				onSkip={() => session.skipField(field)}
				onSubmitValue={(value) => session.commitAnswer(field, value)}
			/>
		</div>
	);
}

/**
 * 제어형 에이전트 채팅 UI 모듈.
 * 프레임리스 헤더 + 2열 아바타 스레드 + QuestionPromptBubble(선택/피커) + 50px 필 Composer(텍스트)로 구성한다.
 */
export function ChatView(props: ChatViewProps) {
	const { answers, assistantName, definition, preview = false } = props;
	// 다음 질문은 새 말풍선의 CSS 등장 모션과 스크롤만으로 잇는다. 대화 전체를 겹쳐 바꾸는 View Transition은
	// 스크롤과 동시에 돌면 이전·새 화면이 다른 위치에 겹쳐 보여(잔상) 쓰지 않는다
	const layout = useMemo(() => formLayout(definition), [definition]);
	const session = useChatSession(
		layout,
		answers,
		props.onSetAnswer,
		props.skipped,
	);
	const conversation = resolveConversation(layout, answers, {
		editingFieldId: session.editingFieldId,
		skippedIds: session.skippedIds,
	});
	return (
		<div className="ob-chat-shell" data-preview={preview ? "true" : undefined}>
			<ChatHeader
				assistantName={assistantName}
				conversation={conversation}
				definition={definition}
				githubUrl={props.githubUrl}
				isEditingSubmission={props.isEditingSubmission}
				onOpenLookup={props.onOpenLookup}
				onReset={
					props.onReset ? () => session.resetSession(props.onReset) : undefined
				}
				onSelectSubmission={props.onSelectSubmission}
				submissions={props.submissions}
			/>
			<ChatThread
				asHeading={props.asHeading ?? false}
				assistantName={assistantName}
				conversation={conversation}
				definition={definition}
				layout={layout}
				onSubmit={props.onSubmit}
				preview={preview}
				session={session}
				submitState={props.submitState}
			/>
			<ActiveComposer
				answers={conversation.answers}
				session={session}
				stage={conversation.stage}
			/>
		</div>
	);
}
