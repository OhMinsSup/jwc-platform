import type { AnswerValue } from "@jwc/form-core/answers/value";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import type { ConversationProgress } from "@jwc/form-core/logic/conversation";
import { Suspense, useState } from "react";

import { FIELD_RENDERERS } from "../form/fields/registry";
import {
	BooleanReply,
	MultiChoiceReply,
	RatingReply,
	SingleChoiceReply,
} from "./chat-choice-replies";
import {
	PromptAgentShell,
	PromptCardHeader,
	PromptFooter,
	useFieldPromptSequence,
} from "./chat-prompt-parts";

const PICKER_LOADING = (
	<output className="block min-h-28" aria-label="입력 항목을 불러오는 중" />
);

function needsExplicitConfirm(field: FieldDef): boolean {
	return (
		field.type === "multi_choice" ||
		field.type === "date" ||
		field.type === "time" ||
		field.type === "datetime" ||
		(field.type === "single_choice" && field.display === "dropdown")
	);
}

function confirmTextOf(
	needsConfirm: boolean,
	isEditing: boolean,
): string | undefined {
	if (!needsConfirm) {
		return undefined;
	}
	return isEditing ? "수정 완료" : "선택 완료";
}

function FallbackPickerReply({
	field,
	buffered,
	invalid,
	onChange,
}: {
	field: FieldDef;
	buffered: AnswerValue | undefined;
	invalid: boolean;
	onChange: (next: AnswerValue | undefined) => void;
}) {
	const Renderer = FIELD_RENDERERS[field.type];
	if (!Renderer) {
		return null;
	}
	return (
		<div className="px-1.5 py-1">
			<Suspense fallback={PICKER_LOADING}>
				<Renderer
					field={field}
					inputId={`chat-field-${field.id}`}
					invalid={invalid}
					onChange={onChange}
					value={buffered}
				/>
			</Suspense>
		</div>
	);
}

interface ReplyBodyProps {
	buffered: AnswerValue | undefined;
	field: FieldDef;
	initialValue: AnswerValue | undefined;
	invalid: boolean;
	onSubmitValue: (value: AnswerValue | undefined) => void;
	onUpdateBuffered: (next: AnswerValue | undefined) => void;
}

function ChoiceReplyBody(props: ReplyBodyProps) {
	const { field, initialValue, buffered, invalid } = props;
	if (field.type === "single_choice") {
		return (
			<SingleChoiceReply
				current={initialValue}
				field={field}
				invalid={invalid}
				onPick={props.onSubmitValue}
				onSelectLocal={props.onUpdateBuffered}
				selected={typeof buffered === "string" ? buffered : undefined}
			/>
		);
	}
	if (field.type === "multi_choice") {
		const selected = Array.isArray(buffered) ? buffered : [];
		return (
			<MultiChoiceReply
				field={field}
				onChangeSelected={props.onUpdateBuffered}
				selected={selected}
			/>
		);
	}
	return null;
}

function ReplyBody(props: ReplyBodyProps) {
	const { field, initialValue, buffered, invalid } = props;
	if (field.type === "boolean") {
		return (
			<BooleanReply
				current={initialValue}
				field={field}
				onPick={props.onSubmitValue}
			/>
		);
	}
	if (field.type === "rating") {
		return (
			<RatingReply
				current={initialValue}
				field={field}
				onPick={props.onSubmitValue}
			/>
		);
	}
	if (field.type === "single_choice" || field.type === "multi_choice") {
		return <ChoiceReplyBody {...props} />;
	}
	return (
		<FallbackPickerReply
			buffered={buffered}
			field={field}
			invalid={invalid}
			onChange={props.onUpdateBuffered}
		/>
	);
}

interface ChatReplyPanelProps {
	assistantName: string;
	error: string | null;
	field: FieldDef;
	initialValue: AnswerValue | undefined;
	isEditing: boolean;
	onCancelEdit: () => void;
	onClearError: () => void;
	onSkip: () => void;
	onSubmitValue: (value: AnswerValue | undefined) => void;
	progress: ConversationProgress;
	questionIndex: number;
	responding?: boolean;
}

function PromptError({ error }: { error: string | null }) {
	if (!error) {
		return null;
	}
	return (
		<p
			className="text-destructive-ink type-label2 mt-2 px-2.5 font-medium"
			role="alert"
		>
			{error}
		</p>
	);
}

function useBufferedAnswer(
	initialValue: AnswerValue | undefined,
	error: string | null,
	onClearError: () => void,
) {
	const [buffered, setBuffered] = useState<AnswerValue | undefined>(
		initialValue,
	);
	const update = (next: AnswerValue | undefined) => {
		setBuffered(next);
		if (error) {
			onClearError();
		}
	};
	return [buffered, update] as const;
}

/**
 * 통합 질문·응답 카드.
 * 설명 말풍선 → 질문 타이틀·선택지 카드(또는 피커)·진행 도트·액션 필을 순차 표시한다.
 */
export function ChatReplyPanel(props: ChatReplyPanelProps) {
	const { error, field, isEditing, responding = false } = props;
	const [buffered, handleBufferedChange] = useBufferedAnswer(
		props.initialValue,
		error,
		props.onClearError,
	);
	const needsConfirm = needsExplicitConfirm(field);
	const { intro, seq } = useFieldPromptSequence(field, true, responding);
	return (
		<PromptAgentShell
			assistantName={props.assistantName}
			intro={intro}
			isEditing={isEditing}
			progress={props.progress}
			responding={responding}
			seq={seq}
		>
			<PromptCardHeader field={field} seq={seq} />
			<div className="ob-prompt-body">
				<ReplyBody
					buffered={buffered}
					field={field}
					initialValue={props.initialValue}
					invalid={Boolean(error)}
					onSubmitValue={props.onSubmitValue}
					onUpdateBuffered={handleBufferedChange}
				/>
			</div>
			<PromptError error={error} />
			<PromptFooter
				confirmLabel={confirmTextOf(needsConfirm, isEditing)}
				isEditing={isEditing}
				onCancelEdit={props.onCancelEdit}
				onConfirm={
					needsConfirm ? () => props.onSubmitValue(buffered) : undefined
				}
				onSkip={props.onSkip}
				progress={props.progress}
				questionIndex={props.questionIndex}
				required={field.required}
			/>
		</PromptAgentShell>
	);
}
