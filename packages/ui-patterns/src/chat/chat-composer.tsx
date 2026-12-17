import type { AnswerValue } from "@jwc/form-core/answers/value";
import type { FieldDef, FieldOf } from "@jwc/form-core/definition/fields";
import {
	isValidPhone,
	validatePhoneDraft,
} from "@jwc/form-core/field-types/text";
import { Label } from "@jwc/ui/components/label";
import { useRef, useState } from "react";
import type { CompositionEvent, KeyboardEvent } from "react";

import {
	ComposerStackBanner,
	LongTextComposerBody,
	SingleLineComposerBody,
} from "./chat-composer-parts";

/** 하단 채팅 입력창(composer)으로 입력하는 텍스트 계열 필드 */
export type TextComposerField =
	| FieldOf<"short_text">
	| FieldOf<"long_text">
	| FieldOf<"number">
	| FieldOf<"phone">
	| FieldOf<"email">;

export function isTextComposerField(
	field: FieldDef,
): field is TextComposerField {
	return (
		field.type === "short_text" ||
		field.type === "long_text" ||
		field.type === "number" ||
		field.type === "phone" ||
		field.type === "email"
	);
}

/** Safari WebKit bug 165004 대응: compositionend 직후 50ms 이내 Enter는 IME 확정 키로 간주 */
const SAFARI_IME_WINDOW_MS = 50;

function shouldBlockImeEnter(
	event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
	lastCompositionEndAt: number | null,
): boolean {
	if (event.nativeEvent.isComposing) {
		return true;
	}
	return (
		lastCompositionEndAt !== null &&
		Math.abs(event.timeStamp - lastCompositionEndAt) < SAFARI_IME_WINDOW_MS
	);
}

function useImeEnterSubmit() {
	const lastCompositionEndRef = useRef<number | null>(null);
	const formRef = useRef<HTMLFormElement>(null);
	const handleCompositionEnd = (
		event: CompositionEvent<HTMLInputElement | HTMLTextAreaElement>,
	) => {
		lastCompositionEndRef.current = event.timeStamp;
	};
	const handleEnterKeyDown = (
		event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
	) => {
		if (event.key !== "Enter" || event.shiftKey) {
			return;
		}
		event.preventDefault();
		if (!shouldBlockImeEnter(event, lastCompositionEndRef.current)) {
			formRef.current?.requestSubmit();
		}
	};
	return { formRef, handleCompositionEnd, handleEnterKeyDown };
}

interface ComposerFieldBodyProps {
	errorId: string;
	field: TextComposerField;
	inputId: string;
	invalid: boolean;
	isEditing: boolean;
	onBlur?: () => void;
	onChangeValue: (next: AnswerValue | undefined) => void;
	onCompositionEnd: (
		event: CompositionEvent<HTMLInputElement | HTMLTextAreaElement>,
	) => void;
	onKeyDown: (
		event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
	) => void;
	onSkip: () => void;
	value: AnswerValue | undefined;
}

function ComposerFieldBody(props: ComposerFieldBodyProps) {
	if (props.field.type === "long_text") {
		return <LongTextComposerBody {...props} field={props.field} />;
	}
	return (
		<SingleLineComposerBody
			errorId={props.errorId}
			field={props.field}
			inputId={props.inputId}
			invalid={props.invalid}
			isEditing={props.isEditing}
			onBlur={props.onBlur}
			onChangeValue={props.onChangeValue}
			onCompositionEnd={props.onCompositionEnd}
			onKeyDown={props.onKeyDown}
			onSkip={props.onSkip}
			value={props.value}
		/>
	);
}

interface ChatComposerProps {
	error: string | null;
	field: TextComposerField;
	initialValue: AnswerValue | undefined;
	isEditing: boolean;
	onCancelEdit: () => void;
	onClearError: () => void;
	onSkip: () => void;
	onSubmitValue: (value: AnswerValue | undefined) => void;
}

function useComposerInput(
	field: TextComposerField,
	initialValue: AnswerValue | undefined,
	error: string | null,
	onClearError: () => void,
) {
	const [draft, setDraft] = useState<AnswerValue | undefined>(initialValue);
	const [liveError, setLiveError] = useState<string | null>(null);
	const handleValueChange = (next: AnswerValue | undefined) => {
		setDraft(next);
		setLiveError(
			field.type === "phone" && typeof next === "string"
				? validatePhoneDraft(next)
				: null,
		);
		if (error) {
			onClearError();
		}
	};
	const handleBlur = () => {
		if (
			field.type === "phone" &&
			typeof draft === "string" &&
			draft !== "" &&
			!isValidPhone(draft)
		) {
			setLiveError("올바른 휴대전화 번호를 입력해주세요 (예: 010-1234-5678)");
		}
	};
	return {
		clearLiveError: () => setLiveError(null),
		displayError: error ?? liveError,
		draft,
		handleBlur,
		handleValueChange,
	};
}

/**
 * OpenBot Composer 구조: 단답/전화/이메일/숫자는 50px 필(pill), 장문은 자동 확장 카드.
 * 모든 입력은 @jwc/ui-patterns/form의 FIELD_RENDERERS(@jwc/ui 기반)를 공유한다.
 */
export function ChatComposer(props: ChatComposerProps) {
	const { error, field, initialValue, isEditing, onClearError } = props;
	const state = useComposerInput(field, initialValue, error, onClearError);
	const ime = useImeEnterSubmit();
	const inputId = `chat-field-${field.id}`;
	const errorId = `${inputId}-error`;

	return (
		<div className="ob-composer-dock">
			<ComposerStackBanner
				error={state.displayError}
				errorId={errorId}
				fieldLabel={field.label}
				isEditing={isEditing}
				onCancelEdit={props.onCancelEdit}
			/>
			<form
				action={() => {
					state.clearLiveError();
					const candidate = state.draft === "" ? undefined : state.draft;
					props.onSubmitValue(candidate);
				}}
				className="ob-composer"
				data-compact={field.type === "long_text" ? undefined : "true"}
				noValidate
				ref={ime.formRef}
			>
				<Label className="sr-only" htmlFor={inputId}>
					{field.label}
				</Label>
				<ComposerFieldBody
					errorId={errorId}
					field={field}
					inputId={inputId}
					invalid={Boolean(state.displayError)}
					isEditing={isEditing}
					onBlur={state.handleBlur}
					onChangeValue={state.handleValueChange}
					onCompositionEnd={ime.handleCompositionEnd}
					onKeyDown={ime.handleEnterKeyDown}
					onSkip={props.onSkip}
					value={state.draft}
				/>
			</form>
		</div>
	);
}
