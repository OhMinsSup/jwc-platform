import { partClass } from "@jwc/ui/lib/utils";
import {
	Field as UiField,
	FieldDescription as UiFieldDescription,
	FieldError as UiFieldError,
	FieldGroup as UiFieldGroup,
	FieldLabel as UiFieldLabel,
} from "@ui-sdk/react/field";
import type { ComponentProps } from "react";

function FieldGroup({
	className,
	...props
}: ComponentProps<typeof UiFieldGroup>) {
	return (
		<UiFieldGroup
			className={partClass(
				"group/field-group @container/field-group flex w-full flex-col gap-5",
				className,
			)}
			data-slot="field-group"
			{...props}
		/>
	);
}

function Field({ className, ...props }: ComponentProps<typeof UiField>) {
	return (
		<UiField
			className={partClass(
				"group/field data-[invalid]:text-destructive flex w-full flex-col gap-2",
				className,
			)}
			data-slot="field"
			{...props}
		/>
	);
}

function FieldLabel({
	className,
	...props
}: ComponentProps<typeof UiFieldLabel>) {
	return (
		<UiFieldLabel
			className={partClass(
				"text-muted-foreground type-label2 flex items-center gap-1 font-medium select-none",
				className,
			)}
			data-slot="field-label"
			{...props}
		/>
	);
}

function FieldDescription({
	className,
	...props
}: ComponentProps<typeof UiFieldDescription>) {
	return (
		<UiFieldDescription
			className={partClass("text-faint-foreground type-caption1", className)}
			data-slot="field-description"
			{...props}
		/>
	);
}

function FieldError({
	className,
	...props
}: ComponentProps<typeof UiFieldError>) {
	return (
		<UiFieldError
			className={partClass(
				"text-destructive-ink type-caption1 font-medium",
				className,
			)}
			data-slot="field-error"
			{...props}
		/>
	);
}

export { Field, FieldDescription, FieldError, FieldGroup, FieldLabel };
