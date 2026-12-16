import type { AnswerValue } from "@jwc/form-core/answers/value";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import type { CompositionEvent, KeyboardEvent } from "react";

export interface FieldProps<F extends FieldDef = FieldDef> {
	className?: string;
	describedBy?: string;
	field: F;
	/** input id (label 연결용) */
	inputId: string;
	invalid: boolean;
	onBlur?: () => void;
	onChange: (value: AnswerValue | undefined) => void;
	onCompositionEnd?: (
		event: CompositionEvent<HTMLInputElement | HTMLTextAreaElement>,
	) => void;
	onKeyDown?: (
		event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>,
	) => void;
	placeholder?: string;
	value: AnswerValue | undefined;
}
