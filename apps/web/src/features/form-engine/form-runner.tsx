import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import { presentationModeOf } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { PageStep } from "@jwc/form-core/logic/visibility";
import { ChatView } from "@jwc/ui-patterns/chat/chat-view";
import { FormStepView } from "@jwc/ui-patterns/form/form-view";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useMemo, useState } from "react";

import { BRAND_GITHUB_URL, BRAND_NAME } from "../../platform/brand";
import { useHumanCheck } from "../../platform/ui/human-check";
import { lockedEditDefinition } from "../submissions/domain/edit-lock";
import { useDeviceSubmissions } from "../submissions/ui/device-submissions";
import { SubmissionLookupDialog } from "../submissions/ui/lookup-form";
import { useLoadSubmissionToDraft } from "./edit-submission-button";
import {
	clearDraft,
	readDraftPending,
	setDraftAnswer,
	setDraftPending,
	setDraftSkipped,
	useDraft,
	useDraftEdit,
	useDraftSkipped,
	useHasDraftPending,
} from "./store";
import { useSubmit } from "./use-submit";

interface FormRunnerProps {
	/** 채팅 모드에서 상단 폼 제목을 페이지의 유일한 h1으로 렌더링할지 여부 */
	asHeading?: boolean;
	definition: FormDefinition;
	onStepChange: (step: PageStep) => void;
	/** 미리보기: 제출 버튼 비활성 */
	preview?: boolean;
	slug: string;
	step: PageStep;
	/** Turnstile 봇 방지 사이트 키 (없거나 미리보기면 위젯 생략) */
	turnstileSiteKey?: string | null;
	/** 웹푸시 VAPID 공개 키 (미리 켜둔 기기 알림을 제출 시 자동 연결) */
	vapidPublicKey?: string | null;
}

function withoutFieldError(
	errors: Record<string, string>,
	fieldId: string,
): Record<string, string> {
	if (!(fieldId in errors)) {
		return errors;
	}
	return Object.fromEntries(
		Object.entries(errors).filter(([key]) => key !== fieldId),
	);
}

function reportFirstFieldError(
	fieldErrors: Record<string, string>,
	onFieldError: (fieldId: string, message: string) => void,
) {
	const [firstFailed] = Object.entries(fieldErrors);
	if (firstFailed) {
		onFieldError(firstFailed[0], firstFailed[1]);
	}
}

function useSubmitHandlers(args: {
	answers: Answers;
	definition: FormDefinition;
	editId: string | undefined;
	human: ReturnType<typeof useHumanCheck>;
	onStepChange: (step: PageStep) => void;
	setErrors: (errors: Record<string, string>) => void;
	slug: string;
	vapidPublicKey: string | null;
}) {
	const {
		answers,
		definition,
		editId,
		human,
		onStepChange,
		setErrors,
		slug,
		vapidPublicKey,
	} = args;
	const submit = useSubmit(slug, definition, { editId, vapidPublicKey });
	const handleChatSubmit = async (
		resolvedAnswers: Answers,
		onFieldError: (fieldId: string, message: string) => void,
	) => {
		await submit.run(resolvedAnswers, human.token, (_step, fieldErrors) =>
			reportFirstFieldError(fieldErrors, onFieldError),
		);
		human.reset();
	};
	const handleFormSubmit = async () => {
		await submit.run(answers, human.token, (failedStep, fieldErrors) => {
			setErrors(fieldErrors);
			onStepChange(failedStep);
		});
		human.reset();
	};
	return { handleChatSubmit, handleFormSubmit, submit };
}

/**
 * 신청 내역 → 수정하기로 연 초안이면 식별·전화번호 질문을 가린 값의 안내문으로 바꾼다
 * (원본 없이 다시 내고, 서버가 저장된 값을 쓴다). 미리보기는 늘 원래 정의.
 */
function useEditableDefinition(props: FormRunnerProps) {
	const edit = useDraftEdit(props.slug);
	const active = props.preview ? null : edit;
	const definition = useMemo(
		() =>
			active
				? lockedEditDefinition(props.definition, active.masked)
				: props.definition,
		[active, props.definition],
	);
	return { definition, editId: active?.submissionId };
}

/** 초안 쓰기 핸들러 (slug마다 고정) */
function useDraftHandlers(slug: string) {
	const handleSetAnswer = useCallback(
		(fieldId: string, value: AnswerValue | undefined) =>
			setDraftAnswer(slug, fieldId, value),
		[slug],
	);
	const handleReset = useCallback(() => clearDraft(slug), [slug]);
	return { handleReset, handleSetAnswer };
}

const EMPTY_PENDING: Answers = {};

function useChatDraftBindings(slug: string, preview: boolean) {
	const skipped = useDraftSkipped(slug);
	const hasPending = useHasDraftPending(slug);
	const onPendingChange = useCallback(
		(fieldId: string, value: AnswerValue | undefined) =>
			setDraftPending(slug, fieldId, value),
		[slug],
	);
	const onSkippedChange = useCallback(
		(next: readonly string[]) => setDraftSkipped(slug, next),
		[slug],
	);
	return {
		pending: preview
			? undefined
			: {
					hasValue: hasPending,
					onChange: onPendingChange,
					value: hasPending ? readDraftPending(slug) : EMPTY_PENDING,
				},
		skipped: { onChange: onSkippedChange, value: skipped },
	};
}

function useRunnerBindings(
	props: FormRunnerProps,
	editable: ReturnType<typeof useEditableDefinition>,
) {
	const { onStepChange, preview = false, slug } = props;
	const { definition, editId } = editable;
	const answers = useDraft(slug);
	const human = useHumanCheck(
		preview ? null : (props.turnstileSiteKey ?? null),
	);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const { handleChatSubmit, handleFormSubmit, submit } = useSubmitHandlers({
		answers,
		definition,
		editId,
		human,
		onStepChange,
		setErrors,
		slug,
		vapidPublicKey: preview ? null : (props.vapidPublicKey ?? null),
	});
	const handleClearError = useCallback(
		(fieldId: string) => setErrors((cur) => withoutFieldError(cur, fieldId)),
		[],
	);
	const { handleReset, handleSetAnswer } = useDraftHandlers(slug);
	return {
		answers,
		errors,
		handleChatSubmit,
		handleClearError,
		handleErrors: setErrors,
		handleFormSubmit,
		handleReset,
		handleSetAnswer,
		submitState: {
			error: submit.error,
			humanWidget: human.widget,
			pending: submit.pending,
			ready: human.ready,
		},
	};
}

function ChatModeStage(props: {
	asHeading: boolean;
	definition: FormDefinition;
	editId: string | undefined;
	preview: boolean;
	slug: string;
	state: ReturnType<typeof useRunnerBindings>;
	turnstileSiteKey: string | null;
}) {
	const navigate = useNavigate();
	const submissions = useDeviceSubmissions();
	const loadToDraft = useLoadSubmissionToDraft();
	const chatDraft = useChatDraftBindings(props.slug, props.preview);
	const [lookupOpen, setLookupOpen] = useState(false);
	const onSelect = (submissionId: string) => {
		navigate({ params: { id: submissionId }, to: "/r/$id" }).catch(() => false);
	};
	return (
		<div className="jwc-mode-stage" key="chat">
			<ChatView
				answers={props.state.answers}
				asHeading={props.asHeading}
				assistantName={
					props.definition.presentation?.assistantName ?? BRAND_NAME
				}
				definition={props.definition}
				githubUrl={BRAND_GITHUB_URL}
				isEditingSubmission={Boolean(props.editId)}
				onOpenLookup={props.preview ? undefined : () => setLookupOpen(true)}
				onReset={props.state.handleReset}
				onSelectSubmission={props.preview ? undefined : onSelect}
				onSetAnswer={props.state.handleSetAnswer}
				onSubmit={props.state.handleChatSubmit}
				pending={chatDraft.pending}
				preview={props.preview}
				skipped={chatDraft.skipped}
				submissions={props.preview ? undefined : submissions}
				submitState={props.state.submitState}
			/>
			{!props.preview && (
				<SubmissionLookupDialog
					onEditSubmission={(item) => loadToDraft(item.submissionId)}
					onOpenChange={setLookupOpen}
					open={lookupOpen}
					turnstileSiteKey={props.turnstileSiteKey}
				/>
			)}
		</div>
	);
}

/**
 * 공개·미리보기 폼 실행 어댑터.
 * 상태(TanStack Store 초안), 제출(TanStack Query 뮤테이션), Turnstile을
 * @jwc/ui-patterns의 제어형 ChatView / FormStepView에 연결한다.
 */
export function FormRunner(props: FormRunnerProps) {
	const { asHeading = false, onStepChange, preview = false, step } = props;
	const editable = useEditableDefinition(props);
	const { definition } = editable;
	const state = useRunnerBindings(props, editable);

	if (presentationModeOf(definition) === "chat") {
		return (
			<ChatModeStage
				asHeading={asHeading}
				definition={definition}
				editId={editable.editId}
				preview={preview}
				slug={props.slug}
				state={state}
				turnstileSiteKey={props.turnstileSiteKey ?? null}
			/>
		);
	}

	return (
		<div className="jwc-mode-stage" key="form">
			<FormStepView
				answers={state.answers}
				definition={definition}
				errors={state.errors}
				onClearError={state.handleClearError}
				onErrors={state.handleErrors}
				onSetAnswer={state.handleSetAnswer}
				onStepChange={onStepChange}
				onSubmit={state.handleFormSubmit}
				preview={preview}
				step={step}
				submitState={state.submitState}
			/>
		</div>
	);
}
