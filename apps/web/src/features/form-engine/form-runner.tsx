import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import { presentationModeOf } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { PageStep } from "@jwc/form-core/logic/visibility";
import { ChatView } from "@jwc/ui-patterns/chat/chat-view";
import { FormStepView } from "@jwc/ui-patterns/form/form-view";
import { lazy, Suspense, useCallback, useMemo, useState } from "react";

import { BRAND_GITHUB_URL, BRAND_NAME } from "../../platform/brand";
import { useHumanCheck } from "../../platform/ui/human-check";
import { lockedEditDefinition } from "../submissions/domain/edit-lock";
import { useDeviceSubmissions } from "../submissions/ui/device-submissions";
import { useChatDraftBindings, useChatStageActions } from "./chat-telemetry";
import { useLoadSubmissionToDraft } from "./edit-submission-button";
import { clearDraft, setDraftAnswer, useDraft, useDraftEdit } from "./store";
import { useSubmit } from "./use-submit";

const SubmissionLookupDialog = lazy(() =>
	import("../submissions/ui/lookup-form").then((mod) => ({
		default: mod.SubmissionLookupDialog,
	})),
);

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
	return {
		definition,
		editId: active?.submissionId,
		masked: active?.masked,
	};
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

function useRunnerBindings(
	props: FormRunnerProps,
	editable: ReturnType<typeof useEditableDefinition>,
) {
	const { onStepChange, preview = false, slug } = props;
	const { definition, editId, masked } = editable;
	const draft = useDraft(slug);
	// 잠긴 질문에 답이 있다는 것을 알아야 그 답을 보고 나오는 질문이 숨지 않는다. 서버는 가린 값을 버리고 저장된 값을 쓴다
	const answers = useMemo(() => ({ ...draft, ...masked }), [draft, masked]);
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

interface ChatModeStageProps {
	asHeading: boolean;
	definition: FormDefinition;
	editId: string | undefined;
	preview: boolean;
	slug: string;
	state: ReturnType<typeof useRunnerBindings>;
	turnstileSiteKey: string | null;
}

function ChatModeStage({
	asHeading,
	definition,
	editId,
	preview,
	slug,
	state,
	turnstileSiteKey,
}: ChatModeStageProps) {
	const submissions = useDeviceSubmissions();
	const loadToDraft = useLoadSubmissionToDraft();
	const chatDraft = useChatDraftBindings(slug, preview);
	const [lookupOpen, setLookupOpen] = useState(false);
	const { handleOpenLookup, handleReset, handleSelect, handleTelemetry } =
		useChatStageActions(slug, preview, state.handleReset, setLookupOpen);
	return (
		<div className="jwc-mode-stage" key="chat">
			<ChatView
				answers={state.answers}
				asHeading={asHeading}
				assistantName={definition.presentation?.assistantName ?? BRAND_NAME}
				definition={definition}
				githubUrl={BRAND_GITHUB_URL}
				isEditingSubmission={Boolean(editId)}
				onOpenLookup={preview ? undefined : handleOpenLookup}
				onReset={handleReset}
				onSelectSubmission={preview ? undefined : handleSelect}
				onSetAnswer={state.handleSetAnswer}
				onSubmit={state.handleChatSubmit}
				onTelemetry={preview ? undefined : handleTelemetry}
				pending={chatDraft.pending}
				preview={preview}
				skipped={chatDraft.skipped}
				submissions={preview ? undefined : submissions}
				submitState={state.submitState}
			/>
			{!preview && lookupOpen && (
				<Suspense fallback={null}>
					<SubmissionLookupDialog
						onEditSubmission={(item) => loadToDraft(item.submissionId)}
						onOpenChange={setLookupOpen}
						open={lookupOpen}
						turnstileSiteKey={turnstileSiteKey}
					/>
				</Suspense>
			)}
		</div>
	);
}

/**
 * 공개·미리보기 폼 실행 어댑터.
 * 상태(localStorage 초안), 제출(TanStack Query 뮤테이션), Turnstile을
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
