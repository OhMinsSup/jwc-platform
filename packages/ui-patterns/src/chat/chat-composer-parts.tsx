import type { AnswerValue } from "@jwc/form-core/answers/value";
import type { FieldOf } from "@jwc/form-core/definition/fields";
import { Button } from "@jwc/ui/components/button";
import {
	AlertCircle,
	ArrowUp,
	Hash,
	Mail,
	MessageSquare,
	Pencil,
	Phone,
	X,
} from "lucide-react";
import type { CompositionEvent, KeyboardEvent } from "react";

import { FIELD_RENDERERS } from "../form/fields/registry";
import { keepComposerFocus } from "./keyboard-handoff";

export type SingleLineField =
	| FieldOf<"short_text">
	| FieldOf<"number">
	| FieldOf<"phone">
	| FieldOf<"email">;

const DEFAULT_PLACEHOLDERS: Record<
	SingleLineField["type"] | "long_text",
	string
> = {
	short_text: "메시지를 입력해 주세요",
	long_text: "답변을 입력해 주세요 (Enter 전송 · Shift+Enter 줄바꿈)",
	phone: "010-0000-0000",
	email: "name@example.com",
	number: "숫자를 입력해 주세요",
};

const FIELD_ICONS = {
	short_text: MessageSquare,
	phone: Phone,
	email: Mail,
	number: Hash,
} as const;

/** 모바일은 16px(type-body1): iOS Safari는 16px보다 작은 입력창에 포커스하면 화면을 확대해 배치가 어긋난다 */
const SINGLE_LINE_INPUT_CLASS =
	"h-9 border-0 bg-transparent px-0.5 py-0 shadow-none focus-visible:ring-0 aria-invalid:ring-0 type-body1 md:type-body2";

const LONG_TEXT_AREA_CLASS =
	"ob-autogrow min-h-11 resize-none border-0 bg-transparent px-1 py-1 shadow-none focus-visible:ring-0 aria-invalid:ring-0 type-body1 md:type-body2";

function StackStatusMessage({
	error,
	errorId,
	fieldLabel,
}: {
	error: string | null;
	errorId: string;
	fieldLabel: string;
}) {
	if (error) {
		return (
			<div className="flex min-w-0 items-start gap-2">
				<AlertCircle
					aria-hidden="true"
					className="mt-0.5 size-3.5 shrink-0"
					strokeWidth={1.75}
				/>
				<p
					className="type-caption1 leading-snug font-medium [overflow-wrap:anywhere] break-keep whitespace-normal"
					id={errorId}
					role="alert"
				>
					{error}
				</p>
			</div>
		);
	}
	return (
		<div className="flex min-w-0 items-start gap-2">
			<Pencil
				aria-hidden="true"
				className="text-muted-foreground mt-0.5 size-3.5 shrink-0"
				strokeWidth={1.75}
			/>
			<p className="text-muted-foreground type-caption1 leading-snug [overflow-wrap:anywhere] break-keep whitespace-normal">
				답변 수정 중 · {fieldLabel}
			</p>
		</div>
	);
}

/** OpenBot ComposerStack: 입력창 위 가장자리 뒤에 겹쳐 열리는 상태·오류 드로어 */
export function ComposerStackBanner({
	error,
	errorId,
	fieldLabel,
	isEditing,
	onCancelEdit,
}: {
	error: string | null;
	errorId: string;
	fieldLabel: string;
	isEditing: boolean;
	onCancelEdit: () => void;
}) {
	if (!error && !isEditing) {
		return null;
	}
	return (
		<div
			className="ob-composer-stack flex items-start justify-between gap-2"
			data-tone={error ? "error" : undefined}
		>
			<StackStatusMessage
				error={error}
				errorId={errorId}
				fieldLabel={fieldLabel}
			/>
			{isEditing && (
				<Button
					aria-label="수정 취소"
					className="text-muted-foreground size-6 shrink-0 rounded-full"
					onClick={onCancelEdit}
					size="icon-xs"
					type="button"
					variant="ghost"
				>
					<X aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
				</Button>
			)}
		</div>
	);
}

function SendButton({ isEditing }: { isEditing: boolean }) {
	return (
		<Button
			aria-label={isEditing ? "답변 수정 완료" : "답변 보내기"}
			className="ob-send-btn size-8 rounded-full p-0"
			onMouseDown={keepComposerFocus}
			size="icon-sm"
			title={isEditing ? "수정 완료" : "보내기"}
			type="submit"
			variant="ghost"
		>
			<ArrowUp aria-hidden="true" className="size-4" strokeWidth={2} />
		</Button>
	);
}

export interface SingleLineComposerBodyProps {
	errorId: string;
	field: SingleLineField;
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

export function SingleLineComposerBody(props: SingleLineComposerBodyProps) {
	const { field, inputId, errorId, invalid, isEditing, value } = props;
	const Icon = FIELD_ICONS[field.type];
	const Renderer = FIELD_RENDERERS[field.type];
	return (
		<>
			<span aria-hidden="true" className="ob-composer-icon-pill">
				<Icon className="size-3.5" strokeWidth={1.75} />
			</span>
			{Renderer && (
				<Renderer
					className={SINGLE_LINE_INPUT_CLASS}
					describedBy={invalid ? errorId : undefined}
					field={field}
					inputId={inputId}
					invalid={invalid}
					onBlur={props.onBlur}
					onChange={props.onChangeValue}
					onCompositionEnd={props.onCompositionEnd}
					onKeyDown={props.onKeyDown}
					placeholder={field.placeholder ?? DEFAULT_PLACEHOLDERS[field.type]}
					value={value}
				/>
			)}
			<div className="flex items-center gap-1.5">
				{!field.required && (
					<Button
						className="rounded-full"
						onClick={props.onSkip}
						onMouseDown={keepComposerFocus}
						size="xs"
						type="button"
						variant="ghost"
					>
						건너뛰기
					</Button>
				)}
				<SendButton isEditing={isEditing} />
			</div>
		</>
	);
}

export interface LongTextComposerBodyProps {
	errorId: string;
	field: FieldOf<"long_text">;
	inputId: string;
	invalid: boolean;
	isEditing: boolean;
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

export function LongTextComposerBody(props: LongTextComposerBodyProps) {
	const { field, inputId, errorId, invalid, isEditing, value } = props;
	const Renderer = FIELD_RENDERERS.long_text;
	return (
		<>
			{Renderer && (
				<Renderer
					className={LONG_TEXT_AREA_CLASS}
					describedBy={invalid ? errorId : undefined}
					field={field}
					inputId={inputId}
					invalid={invalid}
					onChange={props.onChangeValue}
					onCompositionEnd={props.onCompositionEnd}
					onKeyDown={props.onKeyDown}
					placeholder={field.placeholder ?? DEFAULT_PLACEHOLDERS.long_text}
					value={value}
				/>
			)}
			<div className="flex items-center justify-between gap-2 pt-1">
				<span className="ob-composer-hint text-faint-foreground type-caption1 px-1">
					Enter 전송 · Shift+Enter 줄바꿈
				</span>
				<div className="ml-auto flex items-center gap-1.5">
					{!field.required && (
						<Button
							className="rounded-full"
							onClick={props.onSkip}
							onMouseDown={keepComposerFocus}
							size="xs"
							type="button"
							variant="ghost"
						>
							건너뛰기
						</Button>
					)}
					<SendButton isEditing={isEditing} />
				</div>
			</div>
		</>
	);
}
