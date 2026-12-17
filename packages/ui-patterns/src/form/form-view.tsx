import { validateField, validatePage } from "@jwc/form-core/answers/validate";
import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import type {
	FormDefinition,
	PageDef,
} from "@jwc/form-core/definition/definition";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { formLayout } from "@jwc/form-core/definition/layout";
import type { FormLayout } from "@jwc/form-core/definition/layout";
import { validatePhoneDraft } from "@jwc/form-core/field-types/text";
import {
	nextStep,
	pageIndexOf,
	previousPageId,
	resolveVisibility,
	visibleFields,
} from "@jwc/form-core/logic/visibility";
import type { PageStep, Visibility } from "@jwc/form-core/logic/visibility";
import { useMemo, useRef, useState } from "react";

import { useEventHandler } from "../lib/use-event-handler";
import { runScopedTransition } from "../lib/view-transition";
import { EntryAnswer, EntryDialog, withoutEntryField } from "./entry-question";
import { BoundFieldView } from "./field-view";
import { NavButtons, NextButton, ReviewStep, StepHeader } from "./step-parts";
import type { FormSubmitUiState } from "./step-parts";

export interface FormStepViewProps {
	answers: Answers;
	definition: FormDefinition;
	errors: Record<string, string>;
	onClearError: (fieldId: string) => void;
	onErrors: (errors: Record<string, string>) => void;
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void;
	onStepChange: (step: PageStep) => void;
	onSubmit: () => Promise<void> | void;
	preview?: boolean;
	step: PageStep;
	submitState: FormSubmitUiState;
}

function pageViewOf(
	layout: FormLayout,
	visibility: Visibility,
	pageId: string,
) {
	const pageIndex = Math.max(pageIndexOf(layout, pageId), 0);
	const page = layout.pages[pageIndex];
	return page
		? {
				page,
				fields: visibleFields(layout, visibility, pageIndex),
				next: nextStep(layout, visibility, page.id),
			}
		: null;
}

function focusFirstInvalid(
	fields: readonly { id: string }[],
	fieldErrors: Record<string, string>,
): void {
	const first = fields.find((field) => field.id in fieldErrors);
	if (!first) {
		return;
	}
	const target =
		document.getElementById(`field-${first.id}`) ??
		document.getElementById(`field-${first.id}-error`);
	if (typeof target?.scrollIntoView === "function") {
		target.scrollIntoView({ behavior: "smooth", block: "center" });
	}
	target?.focus();
}

interface PageFormProps {
	answers: Answers;
	definition: FormDefinition;
	errors: Record<string, string>;
	fields: readonly FieldDef[];
	layout: FormLayout;
	next: PageStep;
	onBack: (() => void) | undefined;
	onClearError: (fieldId: string) => void;
	onErrors: (errors: Record<string, string>) => void;
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void;
	onStepChange: (step: PageStep) => void;
	page: PageDef;
}

function usePageHandlers(props: PageFormProps) {
	const { answers, errors, fields, layout, next, page } = props;
	const handleSetAnswer = useEventHandler(
		(fieldId: string, value: AnswerValue | undefined) => {
			props.onSetAnswer(fieldId, value);
			const field = layout.byId.get(fieldId);
			if (field?.type === "phone" && typeof value === "string") {
				const draftError = validatePhoneDraft(value);
				if (draftError) {
					props.onErrors({ ...errors, [fieldId]: draftError });
					return;
				}
			}
			props.onClearError(fieldId);
		},
	);
	const handleBlurField = useEventHandler((fieldId: string) => {
		const value = answers[fieldId];
		if (value === undefined || value === "") {
			return;
		}
		const checked = validateField(layout, answers, fieldId);
		const fieldError = checked.ok ? undefined : checked.errors[fieldId];
		if (fieldError) {
			props.onErrors({ ...errors, [fieldId]: fieldError });
		} else if (fieldId in errors) {
			props.onClearError(fieldId);
		}
	});
	const goNext = () => {
		const result = validatePage(layout, answers, page.id);
		props.onErrors(result.ok ? {} : result.errors);
		if (result.ok) {
			props.onStepChange(next);
		} else {
			focusFirstInvalid(fields, result.errors);
		}
	};
	return { goNext, handleBlurField, handleSetAnswer };
}

function PageForm(props: PageFormProps) {
	const { answers, definition, errors, fields, onBack, page } = props;
	const inputs = withoutEntryField(definition, fields);
	const { goNext, handleBlurField, handleSetAnswer } = usePageHandlers(props);
	return (
		<form action={goNext} className="space-y-8" noValidate>
			<StepHeader description={page.description} title={page.title} />
			{inputs.length < fields.length && (
				<EntryAnswer
					answers={answers}
					definition={definition}
					onSetAnswer={props.onSetAnswer}
				/>
			)}
			{inputs.map((field) => (
				<BoundFieldView
					error={errors[field.id]}
					field={field}
					key={field.id}
					onBlurField={handleBlurField}
					onSetAnswer={handleSetAnswer}
					value={answers[field.id]}
				/>
			))}
			<NavButtons onBack={onBack}>
				<NextButton />
			</NavButtons>
		</form>
	);
}

function stepRank(layout: FormLayout, step: PageStep): number {
	return step.kind === "review"
		? layout.pages.length
		: Math.max(pageIndexOf(layout, step.pageId), 0);
}

function useStepTransition(
	layout: FormLayout,
	step: PageStep,
	onStepChange: (next: PageStep) => void,
) {
	const shellRef = useRef<HTMLDivElement>(null);
	const [direction, setDirection] = useState<"forward" | "backward">("forward");
	const navigateStep = (next: PageStep) => {
		const nextDir =
			stepRank(layout, next) < stepRank(layout, step) ? "backward" : "forward";
		runScopedTransition(shellRef.current, () => {
			setDirection(nextDir);
			onStepChange(next);
		});
	};
	return { direction, navigateStep, shellRef };
}

function StepStage({
	layout,
	navigateStep,
	previous,
	props,
	view,
	visibility,
}: {
	layout: FormLayout;
	navigateStep: (next: PageStep) => void;
	previous: string | null;
	props: FormStepViewProps;
	view: ReturnType<typeof pageViewOf>;
	visibility: Visibility;
}) {
	const goBack = () => {
		if (previous) {
			navigateStep({ kind: "page", pageId: previous });
		}
	};
	if (props.step.kind === "review") {
		return (
			<ReviewStep
				onBack={goBack}
				onEdit={(pageId) => navigateStep({ kind: "page", pageId })}
				onSubmit={props.onSubmit}
				preview={props.preview ?? false}
				review={{ definition: props.definition, layout, visibility }}
				submitState={props.submitState}
			/>
		);
	}
	return view ? (
		<PageForm
			answers={props.answers}
			definition={props.definition}
			errors={props.errors}
			layout={layout}
			onBack={previous ? goBack : undefined}
			onClearError={props.onClearError}
			onErrors={props.onErrors}
			onSetAnswer={props.onSetAnswer}
			onStepChange={navigateStep}
			{...view}
		/>
	) : null;
}

/**
 * 기본 폼 모드 UI (제어 컴포넌트).
 * 진입 질문 팝업 · 페이지별 질문 렌더 · 검증 · 확인/제출 화면을 하나의 깊은 모듈로 묶는다.
 */
export function FormStepView(props: FormStepViewProps) {
	const { answers, definition, step } = props;
	const layout = useMemo(() => formLayout(definition), [definition]);
	const visibility = resolveVisibility(layout, answers);
	const previous = previousPageId(layout, visibility, step);
	const { direction, navigateStep, shellRef } = useStepTransition(
		layout,
		step,
		props.onStepChange,
	);
	const view =
		step.kind === "page" ? pageViewOf(layout, visibility, step.pageId) : null;

	return (
		<div className="jwc-form-shell" ref={shellRef}>
			<EntryDialog
				answers={answers}
				definition={definition}
				onSetAnswer={props.onSetAnswer}
			/>
			<div
				className="jwc-form-step"
				data-direction={direction}
				key={step.kind === "review" ? "review" : step.pageId}
			>
				<StepStage
					layout={layout}
					navigateStep={navigateStep}
					previous={previous}
					props={props}
					view={view}
					visibility={visibility}
				/>
			</div>
		</div>
	);
}
