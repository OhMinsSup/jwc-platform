import { Button } from "@jwc/ui/components/button";
import { OVERLAY_BACKDROP_CLASS } from "@jwc/ui/lib/presentation";
import { cn, partClass } from "@jwc/ui/lib/utils";
import {
	AlertDialog as UiAlertDialog,
	AlertDialogBackdrop as UiAlertDialogBackdrop,
	AlertDialogClose as UiAlertDialogClose,
	AlertDialogContent as UiAlertDialogContent,
	AlertDialogDescription as UiAlertDialogDescription,
	AlertDialogTitle as UiAlertDialogTitle,
	AlertDialogTrigger as UiAlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import type { ComponentProps } from "react";

const CONTENT_CLASS =
	"group/alert-dialog-content data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 bg-popover text-popover-foreground border-border shadow-elev-xl data-closed:animate-out data-open:animate-in fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-5 rounded-3xl border p-6 duration-150 outline-none data-[size=default]:sm:max-w-md data-[size=sm]:max-w-xs";

function AlertDialog(props: ComponentProps<typeof UiAlertDialog>) {
	return <UiAlertDialog data-slot="alert-dialog" {...props} />;
}

function AlertDialogTrigger(
	props: ComponentProps<typeof UiAlertDialogTrigger>,
) {
	return <UiAlertDialogTrigger data-slot="alert-dialog-trigger" {...props} />;
}

function AlertDialogBackdrop({
	className,
	...props
}: ComponentProps<typeof UiAlertDialogBackdrop>) {
	return (
		<UiAlertDialogBackdrop
			className={partClass(OVERLAY_BACKDROP_CLASS, className)}
			data-slot="alert-dialog-overlay"
			{...props}
		/>
	);
}

function AlertDialogContent({
	className,
	size = "default",
	...props
}: ComponentProps<typeof UiAlertDialogContent> & {
	size?: "default" | "sm";
}) {
	return (
		<>
			<AlertDialogBackdrop />
			<UiAlertDialogContent
				className={partClass(CONTENT_CLASS, className)}
				data-size={size}
				data-slot="alert-dialog-content"
				{...props}
			/>
		</>
	);
}

function AlertDialogHeader({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"grid grid-rows-[auto_1fr] place-items-center gap-1.5 text-center sm:group-data-[size=default]/alert-dialog-content:place-items-start sm:group-data-[size=default]/alert-dialog-content:text-left",
				className,
			)}
			data-slot="alert-dialog-header"
			{...props}
		/>
	);
}

function AlertDialogFooter({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			className={cn(
				"bg-raised border-rule -mx-6 -mb-6 flex flex-col-reverse gap-2 rounded-b-3xl border-t px-6 py-4 group-data-[size=sm]/alert-dialog-content:grid group-data-[size=sm]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-end",
				className,
			)}
			data-slot="alert-dialog-footer"
			{...props}
		/>
	);
}

function AlertDialogTitle({
	className,
	...props
}: ComponentProps<typeof UiAlertDialogTitle>) {
	return (
		<UiAlertDialogTitle
			className={partClass("type-headline1 font-semibold", className)}
			data-slot="alert-dialog-title"
			{...props}
		/>
	);
}

function AlertDialogDescription({
	className,
	...props
}: ComponentProps<typeof UiAlertDialogDescription>) {
	return (
		<UiAlertDialogDescription
			className={partClass(
				"text-muted-foreground type-label1 *:[a]:hover:text-foreground text-balance md:text-pretty *:[a]:underline *:[a]:underline-offset-3",
				className,
			)}
			data-slot="alert-dialog-description"
			{...props}
		/>
	);
}

function AlertDialogAction({
	className,
	variant = "default",
	size = "default",
	...props
}: ComponentProps<typeof UiAlertDialogClose> &
	Pick<ComponentProps<typeof Button>, "variant" | "size">) {
	return (
		<UiAlertDialogClose
			className={partClass("", className)}
			data-slot="alert-dialog-action"
			render={<Button size={size} variant={variant} />}
			{...props}
		/>
	);
}

function AlertDialogCancel({
	className,
	variant = "outline",
	size = "default",
	...props
}: ComponentProps<typeof UiAlertDialogClose> &
	Pick<ComponentProps<typeof Button>, "variant" | "size">) {
	return (
		<UiAlertDialogClose
			className={partClass("", className)}
			data-slot="alert-dialog-cancel"
			render={<Button size={size} variant={variant} />}
			{...props}
		/>
	);
}

export {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
	AlertDialogTrigger,
};
