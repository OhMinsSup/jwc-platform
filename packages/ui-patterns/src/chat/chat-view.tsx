import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { formLayout } from "@jwc/form-core/definition/layout";
import { resolveConversation } from "@jwc/form-core/logic/conversation";
import type { ConversationStage } from "@jwc/form-core/logic/conversation";
import { useMemo } from "react";

import type { FormSubmitUiState } from "../form/step-parts";
import { ChatComposer, isTextComposerField } from "./chat-composer";
import type { ChatSubmissionRoom } from "./chat-drawer-rooms";
import { ChatHeader } from "./chat-header";
import { useChatSession } from "./chat-session";
import type { ChatPendingBinding, ChatSkippedBinding } from "./chat-session";
import { ChatThread } from "./chat-thread";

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
	pending?: ChatPendingBinding;
	preview?: boolean;
	skipped?: ChatSkippedBinding;
	submissions?: readonly ChatSubmissionRoom[];
	submitState: FormSubmitUiState;
}

function ActiveComposer({
	answers,
	pending,
	session,
	stage,
}: {
	answers: Answers;
	pending?: ChatPendingBinding;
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
				initialValue={answers[field.id] ?? pending?.value[field.id]}
				isEditing={isEditing}
				key={`${field.id}:${session.resetVersion}`}
				onCancelEdit={() => session.cancelEdit()}
				onClearError={() => session.clearError()}
				onDraftChange={
					!isEditing && pending
						? (next) => pending.onChange(field.id, next)
						: undefined
				}
				onSkip={() => session.skipField(field)}
				onSubmitValue={(value) => session.commitAnswer(field, value)}
			/>
		</div>
	);
}

function useChatRuntime(props: ChatViewProps) {
	const { answers, definition, preview = false } = props;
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
	const hasPending =
		props.pending?.hasValue ??
		Object.keys(props.pending?.value ?? {}).length > 0;
	const hasSavedDraft =
		!preview && (conversation.answeredTurns.length > 0 || hasPending);
	return { conversation, hasSavedDraft, layout, session };
}

/**
 * 제어형 에이전트 채팅 UI 모듈.
 * 프레임리스 헤더 + 2열 아바타 스레드 + QuestionPromptBubble(선택/피커) + 50px 필 Composer(텍스트)로 구성한다.
 */
export function ChatView(props: ChatViewProps) {
	const { assistantName, definition, preview = false } = props;
	const { conversation, hasSavedDraft, layout, session } =
		useChatRuntime(props);
	const handleReset = props.onReset
		? () => session.resetSession(props.onReset)
		: undefined;
	return (
		<div className="ob-chat-shell" data-preview={preview ? "true" : undefined}>
			<ChatHeader
				assistantName={assistantName}
				conversation={conversation}
				definition={definition}
				githubUrl={props.githubUrl}
				hasSavedDraft={hasSavedDraft}
				isEditingSubmission={props.isEditingSubmission}
				onOpenLookup={props.onOpenLookup}
				onReset={handleReset}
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
				pending={props.pending}
				preview={preview}
				session={session}
				submitState={props.submitState}
			/>
			<ActiveComposer
				answers={conversation.answers}
				pending={props.pending}
				session={session}
				stage={conversation.stage}
			/>
		</div>
	);
}
