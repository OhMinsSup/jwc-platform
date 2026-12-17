import type { FieldOf } from "@jwc/form-core/definition/fields";
import { formatPhoneInput } from "@jwc/form-core/field-types/text";
import { Input } from "@jwc/ui/components/input";
import { Textarea } from "@jwc/ui/components/textarea";
import { cn } from "@jwc/ui/lib/utils";

import type { FieldProps } from "./types";

const INPUT_CLASS = "h-12 px-3.5 md:type-body2";
const TEXTAREA_CLASS = "md:type-body2 min-h-28 resize-y px-3.5 py-3";

function textValue(value: unknown): string {
	return typeof value === "string" ? value : "";
}

export function ShortTextField({
	className,
	describedBy,
	field,
	inputId,
	value,
	invalid,
	onBlur,
	onChange,
	onCompositionEnd,
	onKeyDown,
	placeholder,
}: FieldProps<FieldOf<"short_text">>) {
	return (
		<Input
			aria-describedby={describedBy}
			aria-invalid={invalid}
			className={cn(INPUT_CLASS, className)}
			id={inputId}
			maxLength={field.maxLength}
			onBlur={onBlur}
			onChange={(e) => onChange(e.target.value)}
			onCompositionEnd={onCompositionEnd}
			onKeyDown={onKeyDown}
			placeholder={placeholder ?? field.placeholder}
			value={textValue(value)}
		/>
	);
}

export function LongTextField({
	className,
	describedBy,
	field,
	inputId,
	value,
	invalid,
	onBlur,
	onChange,
	onCompositionEnd,
	onKeyDown,
	placeholder,
}: FieldProps<FieldOf<"long_text">>) {
	return (
		<Textarea
			aria-describedby={describedBy}
			aria-invalid={invalid}
			className={cn(TEXTAREA_CLASS, className)}
			id={inputId}
			maxLength={field.maxLength}
			onBlur={onBlur}
			onChange={(e) => onChange(e.target.value)}
			onCompositionEnd={onCompositionEnd}
			onKeyDown={onKeyDown}
			placeholder={placeholder ?? field.placeholder}
			value={textValue(value)}
		/>
	);
}

export function EmailField({
	className,
	describedBy,
	field,
	inputId,
	value,
	invalid,
	onBlur,
	onChange,
	onCompositionEnd,
	onKeyDown,
	placeholder,
}: FieldProps<FieldOf<"email">>) {
	return (
		<Input
			aria-describedby={describedBy}
			aria-invalid={invalid}
			autoComplete="email"
			className={cn(INPUT_CLASS, className)}
			id={inputId}
			inputMode="email"
			onBlur={onBlur}
			onChange={(e) => onChange(e.target.value)}
			onCompositionEnd={onCompositionEnd}
			onKeyDown={onKeyDown}
			placeholder={placeholder ?? field.placeholder}
			type="email"
			value={textValue(value)}
		/>
	);
}

/** Google libphonenumber 기반으로 입력 중에도 010-0000-0000 형태로 정리한다. 저장 시 정규화는 form-core가 담당. */
export function PhoneField({
	className,
	describedBy,
	field,
	inputId,
	value,
	invalid,
	onBlur,
	onChange,
	onCompositionEnd,
	onKeyDown,
	placeholder,
}: FieldProps<FieldOf<"phone">>) {
	return (
		<Input
			aria-describedby={describedBy}
			aria-invalid={invalid}
			autoComplete="tel"
			className={cn(INPUT_CLASS, className)}
			id={inputId}
			inputMode="tel"
			maxLength={20}
			onBlur={onBlur}
			onChange={(e) => onChange(formatPhoneInput(e.target.value))}
			onCompositionEnd={onCompositionEnd}
			onKeyDown={onKeyDown}
			placeholder={placeholder ?? field.placeholder ?? "010-0000-0000"}
			type="tel"
			value={formatPhoneInput(textValue(value))}
		/>
	);
}

export function NumberField({
	className,
	describedBy,
	field,
	inputId,
	value,
	invalid,
	onBlur,
	onChange,
	onCompositionEnd,
	onKeyDown,
	placeholder,
}: FieldProps<FieldOf<"number">>) {
	return (
		<Input
			aria-describedby={describedBy}
			aria-invalid={invalid}
			className={cn(INPUT_CLASS, className)}
			id={inputId}
			inputMode={field.integer ? "numeric" : "decimal"}
			max={field.max}
			min={field.min}
			onBlur={onBlur}
			onChange={(e) =>
				onChange(e.target.value === "" ? undefined : Number(e.target.value))
			}
			onCompositionEnd={onCompositionEnd}
			onKeyDown={onKeyDown}
			placeholder={placeholder ?? field.placeholder}
			step={field.integer ? 1 : "any"}
			type="number"
			value={typeof value === "number" ? String(value) : ""}
		/>
	);
}
