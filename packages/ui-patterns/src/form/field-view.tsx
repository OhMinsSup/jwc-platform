import type { AnswerValue } from "@jwc/form-core/answers/value";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { Label } from "@jwc/ui/components/label";
import { memo, Suspense, useCallback } from "react";

import { Callout } from "../components/callout";
import { labelIdOf } from "./fields/label-id";
import { FIELD_RENDERERS } from "./fields/registry";

export interface FieldViewProps {
	error?: string;
	field: FieldDef;
	onBlur?: () => void;
	onChange: (value: AnswerValue | undefined) => void;
	value: AnswerValue | undefined;
}

const INPUT_LOADING = (
	<output className="block min-h-12" aria-label="입력 항목을 불러오는 중" />
);

function FieldHeading({
	field,
	inputId,
}: {
	field: FieldDef;
	inputId: string;
}) {
	return (
		<div className="space-y-1">
			{/* 띄어쓰기 없는 긴 제목도 줄을 바꾼다 (Label은 flex라 그대로면 최소 폭이 제목 전체가 된다) */}
			<Label
				className="type-body2 gap-0.5 font-semibold [overflow-wrap:anywhere]"
				htmlFor={inputId}
				id={labelIdOf(inputId)}
			>
				{field.label}
				{field.required && (
					<>
						<span aria-hidden="true" className="text-destructive">
							*
						</span>
						<span className="sr-only"> (필수)</span>
					</>
				)}
			</Label>
			{field.description && (
				<p className="text-muted-foreground type-label1 whitespace-pre-line">
					{field.description}
				</p>
			)}
		</div>
	);
}

function FieldError({ error, id }: { error: string | undefined; id: string }) {
	if (!error) {
		return null;
	}
	return (
		<p
			className="jwc-field-error text-destructive-ink type-label2 font-medium"
			id={id}
			role="alert"
		>
			{error}
		</p>
	);
}

/** 라벨·설명·오류 표시는 모든 타입에 공통, 입력부만 레지스트리에서 고른다 */
export const FieldView = memo(function FieldViewInner({
	field,
	value,
	error,
	onBlur,
	onChange,
}: FieldViewProps) {
	const Renderer = FIELD_RENDERERS[field.type];
	const inputId = `field-${field.id}`;
	const errorId = `${inputId}-error`;

	if (!Renderer) {
		return (
			<Callout title={field.label} tone="info">
				{field.description && (
					<p className="text-muted-foreground whitespace-pre-line">
						{field.description}
					</p>
				)}
			</Callout>
		);
	}

	return (
		<div
			aria-describedby={error ? errorId : undefined}
			className="jwc-field-enter space-y-3"
			onBlur={onBlur}
		>
			<FieldHeading field={field} inputId={inputId} />
			<div className="ph-no-capture">
				<Suspense fallback={INPUT_LOADING}>
					<Renderer
						describedBy={error ? errorId : undefined}
						field={field}
						inputId={inputId}
						invalid={Boolean(error)}
						onChange={onChange}
						value={value}
					/>
				</Suspense>
			</div>
			<FieldError error={error} id={errorId} />
		</div>
	);
});

/** 필드별 onChange 안정 래퍼 (페이지에서 답변·오류가 바뀐 필드만 다시 그린다) */
export const BoundFieldView = memo(function BoundFieldViewInner({
	field,
	value,
	error,
	onBlurField,
	onSetAnswer,
	onClearError,
}: {
	error: string | undefined;
	field: FieldDef;
	onBlurField?: (fieldId: string) => void;
	onClearError?: (fieldId: string) => void;
	onSetAnswer: (fieldId: string, value: AnswerValue | undefined) => void;
	value: AnswerValue | undefined;
}) {
	const handleChange = useCallback(
		(next: AnswerValue | undefined) => {
			onSetAnswer(field.id, next);
			onClearError?.(field.id);
		},
		[field.id, onSetAnswer, onClearError],
	);
	const handleBlur = useCallback(() => {
		onBlurField?.(field.id);
	}, [field.id, onBlurField]);
	return (
		<FieldView
			error={error}
			field={field}
			onBlur={onBlurField ? handleBlur : undefined}
			onChange={handleChange}
			value={value}
		/>
	);
});
