import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import { presentationModeOf } from "@jwc/form-core/definition/definition";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { PageStep } from "@jwc/form-core/logic/visibility";
import { ChatView } from "@jwc/ui-patterns/chat/chat-view";
import { FormStepView } from "@jwc/ui-patterns/form/form-view";
import { useCallback, useState } from "react";

import { BRAND_NAME } from "../../platform/brand";
import { useHumanCheck } from "./human-check";
import {
	clearDraft,
	setDraftAnswer,
	setDraftSkipped,
	useDraft,
	useDraftSkipped,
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
	human: ReturnType<typeof useHumanCheck>;
	onStepChange: (step: PageStep) => void;
	setErrors: (errors: Record<string, string>) => void;
	slug: string;
	vapidPublicKey: string | null;
}) {
	const {
		answers,
		definition,
		human,
		onStepChange,
		setErrors,
		slug,
		vapidPublicKey,
	} = args;
	const submit = useSubmit(slug, definition, vapidPublicKey);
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

function useRunnerBindings(props: FormRunnerProps) {
	const { definition, onStepChange, preview = false, slug } = props;
	const answers = useDraft(slug);
	const skipped = useDraftSkipped(slug);
	const human = useHumanCheck(
		preview ? null : (props.turnstileSiteKey ?? null),
	);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const { handleChatSubmit, handleFormSubmit, submit } = useSubmitHandlers({
		answers,
		definition,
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
	const handleSetAnswer = useCallback(
		(fieldId: string, value: AnswerValue | undefined) =>
			setDraftAnswer(slug, fieldId, value),
		[slug],
	);
	const handleSetSkipped = useCallback(
		(next: readonly string[]) => setDraftSkipped(slug, next),
		[slug],
	);
	const handleReset = useCallback(() => clearDraft(slug), [slug]);
	return {
		answers,
		errors,
		handleChatSubmit,
		handleClearError,
		handleErrors: setErrors,
		handleFormSubmit,
		handleReset,
		handleSetAnswer,
		skipped: { onChange: handleSetSkipped, value: skipped },
		submitState: {
			error: submit.error,
			humanWidget: human.widget,
			pending: submit.pending,
			ready: human.ready,
		},
	};
}

/**
 * 공개·미리보기 폼 실행 어댑터.
 * 상태(TanStack Store 초안), 제출(TanStack Query 뮤테이션), Turnstile을
 * @jwc/ui-patterns의 제어형 ChatView / FormStepView에 연결한다.
 */
export function FormRunner(props: FormRunnerProps) {
	const {
		asHeading = false,
		definition,
		onStepChange,
		preview = false,
		step,
	} = props;
	const state = useRunnerBindings(props);

	const mode = presentationModeOf(definition);

	if (mode === "chat") {
		return (
			<div className="jwc-mode-stage" key="chat">
				<ChatView
					answers={state.answers}
					asHeading={asHeading}
					assistantName={definition.presentation?.assistantName ?? BRAND_NAME}
					definition={definition}
					onReset={state.handleReset}
					onSetAnswer={state.handleSetAnswer}
					onSubmit={state.handleChatSubmit}
					preview={preview}
					skipped={state.skipped}
					submitState={state.submitState}
				/>
			</div>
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
