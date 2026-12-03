import { Button } from "@jwc/ui/components/button";
import {
	DIALOG_SHEET_CLASS,
	OVERLAY_BACKDROP_CLASS,
} from "@jwc/ui/lib/presentation";
import { cn, partClass } from "@jwc/ui/lib/utils";
import {
	Dialog as UiDialog,
	DialogBackdrop as UiDialogBackdrop,
	DialogClose as UiDialogClose,
	DialogContent as UiDialogContent,
	DialogDescription as UiDialogDescription,
	DialogTitle as UiDialogTitle,
	DialogTrigger as UiDialogTrigger,
} from "@ui-sdk/react/dialog";
import { XIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

const CONTENT_CLASS = cn(
	"data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 bg-popover text-popover-foreground border-border shadow-elev-xl data-closed:animate-out data-open:animate-in fixed top-1/2 left-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-5 rounded-3xl border p-6 text-sm duration-150 outline-none sm:max-w-md",
	DIALOG_SHEET_CLASS,
);

function Dialog({
	presentation = "auto",
	...props
}: ComponentProps<typeof UiDialog>) {
	return <UiDialog data-slot="dialog" presentation={presentation} {...props} />;
}

function DialogTrigger(props: ComponentProps<typeof UiDialogTrigger>) {
	return <UiDialogTrigger data-slot="dialog-trigger" {...props} />;
}

function DialogClose(props: ComponentProps<typeof UiDialogClose>) {
	return <UiDialogClose data-slot="dialog-close" {...props} />;
}

function DialogBackdrop({
	className,
	...props
}: ComponentProps<typeof UiDialogBackdrop>) {
	return (
		<UiDialogBackdrop
			className={partClass(OVERLAY_BACKDROP_CLASS, className)}
			data-slot="dialog-overlay"
			{...props}
		/>
	);
}

function DialogContent({
	className,
	children,
	showCloseButton = true,
	...props
}: Omit<ComponentProps<typeof UiDialogContent>, "children"> & {
	children?: ReactNode;
	showCloseButton?: boolean;
}) {
	return (
		<>
			<DialogBackdrop />
			<UiDialogContent
				className={partClass(CONTENT_CLASS, className)}
				data-slot="dialog-content"
				{...props}
			>
				{children}
				{showCloseButton && (
					<UiDialogClose
						data-slot="dialog-close"
						render={
							<Button
								className="absolute top-4 right-4"
								size="icon-sm"
								variant="ghost"
							/>
						}
					>
						<XIcon aria-hidden />
						<span className="sr-only">닫기</span>
					</UiDialogClose>
				)}
			</UiDialogContent>
		</>
	);
}

function DialogHeader({ className, ...props }: ComponentProps<"div">) {
	return (
		<div
			className={cn("flex flex-col gap-2", className)}
			data-slot="dialog-header"
			{...props}
		/>
	);
}

function DialogFooter({
	className,
	showCloseButton = false,
	children,
	...props
}: ComponentProps<"div"> & {
	showCloseButton?: boolean;
}) {
	return (
		<div
			className={cn(
				"bg-raised border-rule -mx-6 -mb-6 flex flex-col-reverse gap-2 rounded-b-3xl border-t px-6 py-4 sm:flex-row sm:justify-end",
				className,
			)}
			data-slot="dialog-footer"
			{...props}
		>
			{children}
			{showCloseButton && (
				<UiDialogClose render={<Button variant="outline" />}>
					닫기
				</UiDialogClose>
			)}
		</div>
	);
}

function DialogTitle({
	className,
	...props
}: ComponentProps<typeof UiDialogTitle>) {
	return (
		<UiDialogTitle
			className={partClass("type-headline1 font-semibold", className)}
			data-slot="dialog-title"
			{...props}
		/>
	);
}

function DialogDescription({
	className,
	...props
}: ComponentProps<typeof UiDialogDescription>) {
	return (
		<UiDialogDescription
			className={partClass(
				"text-muted-foreground type-label1 *:[a]:hover:text-foreground *:[a]:underline *:[a]:underline-offset-3",
				className,
			)}
			data-slot="dialog-description"
			{...props}
		/>
	);
}

export {
	Dialog,
	DialogBackdrop,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
};
