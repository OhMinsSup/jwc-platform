import { POPOVER_SHEET_CLASS } from "@jwc/ui/lib/presentation";
import { cn, partClass } from "@jwc/ui/lib/utils";
import {
	Select as UiSelect,
	SelectContent as UiSelectContent,
	SelectGroup as UiSelectGroup,
	SelectGroupLabel as UiSelectGroupLabel,
	SelectItem as UiSelectItem,
	SelectItemIndicator as UiSelectItemIndicator,
	SelectItemText as UiSelectItemText,
	SelectList as UiSelectList,
	SelectScrollDownArrow as UiSelectScrollDownArrow,
	SelectScrollUpArrow as UiSelectScrollUpArrow,
	SelectSeparator as UiSelectSeparator,
	SelectTrigger as UiSelectTrigger,
	SelectValue as UiSelectValue,
} from "@ui-sdk/react/select";
import { CheckIcon, ChevronDownIcon, ChevronUpIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

const TRIGGER_CLASS =
	"border-input bg-card text-foreground hover:border-border-strong focus-visible:border-ring focus-visible:ring-ring-halo aria-invalid:border-destructive aria-invalid:ring-destructive-halo data-placeholder:text-faint-foreground type-label1 flex w-fit items-center justify-between gap-1.5 rounded-xl border py-2 pr-2.5 pl-3 whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-3 data-[size=default]:h-10 data-[size=sm]:h-8 data-[size=sm]:rounded-lg data-[size=sm]:type-label2 data-[size=lg]:h-12 data-[size=lg]:px-3.5 data-[size=lg]:md:type-body2 *:data-[slot=select-value]:line-clamp-1 *:data-[slot=select-value]:flex *:data-[slot=select-value]:items-center *:data-[slot=select-value]:gap-1.5 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

const CONTENT_CLASS = cn(
	"data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 bg-popover text-popover-foreground border-border shadow-elev-lg data-closed:animate-out data-open:animate-in z-50 max-h-(--available-height) w-(--anchor-width) min-w-36 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-2xl border p-1.5 duration-100 outline-none",
	POPOVER_SHEET_CLASS,
);

const ITEM_CLASS =
	"data-highlighted:bg-accent data-highlighted:text-accent-foreground focus:bg-accent focus:text-accent-foreground data-selected:text-primary data-selected:font-semibold type-label1 relative flex w-full cursor-default items-center gap-1.5 rounded-lg py-2 pr-8 pl-2.5 outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

function Select<T = string>({
	presentation = "auto",
	...props
}: ComponentProps<typeof UiSelect<T, false>>) {
	return <UiSelect<T> presentation={presentation} {...props} />;
}

function SelectGroup({
	className,
	...props
}: ComponentProps<typeof UiSelectGroup>) {
	return (
		<UiSelectGroup
			className={partClass("scroll-my-1 py-1", className)}
			data-slot="select-group"
			{...props}
		/>
	);
}

function SelectValue({
	className,
	...props
}: ComponentProps<typeof UiSelectValue>) {
	return (
		<UiSelectValue
			className={partClass("flex flex-1 text-left", className)}
			data-slot="select-value"
			{...props}
		/>
	);
}

function SelectTrigger({
	className,
	size = "default",
	children,
	...props
}: Omit<ComponentProps<typeof UiSelectTrigger>, "children"> & {
	children?: ReactNode;
	size?: "sm" | "default" | "lg";
}) {
	return (
		<UiSelectTrigger
			className={partClass(TRIGGER_CLASS, className)}
			data-size={size}
			data-slot="select-trigger"
			{...props}
		>
			{children}
			<ChevronDownIcon
				aria-hidden
				className="text-muted-foreground pointer-events-none size-4"
			/>
		</UiSelectTrigger>
	);
}

function SelectContent({
	className,
	children,
	side = "bottom",
	sideOffset = 4,
	align = "start",
	...props
}: ComponentProps<typeof UiSelectContent>) {
	return (
		<UiSelectContent
			align={align}
			className={partClass(CONTENT_CLASS, className)}
			data-slot="select-content"
			side={side}
			sideOffset={sideOffset}
			{...props}
		>
			<UiSelectScrollUpArrow
				className="bg-popover top-0 z-10 flex w-full cursor-default items-center justify-center py-1 [&_svg]:size-4"
				data-slot="select-scroll-up-button"
			>
				<ChevronUpIcon aria-hidden />
			</UiSelectScrollUpArrow>
			<UiSelectList>{children}</UiSelectList>
			<UiSelectScrollDownArrow
				className="bg-popover bottom-0 z-10 flex w-full cursor-default items-center justify-center py-1 [&_svg]:size-4"
				data-slot="select-scroll-down-button"
			>
				<ChevronDownIcon aria-hidden />
			</UiSelectScrollDownArrow>
		</UiSelectContent>
	);
}

function SelectLabel({
	className,
	...props
}: ComponentProps<typeof UiSelectGroupLabel>) {
	return (
		<UiSelectGroupLabel
			className={partClass(
				"text-faint-foreground type-caption1 px-2.5 py-1 font-semibold",
				className,
			)}
			data-slot="select-label"
			{...props}
		/>
	);
}

function SelectItem<T = string>({
	className,
	children,
	hint,
	...props
}: Omit<ComponentProps<typeof UiSelectItem<T>>, "children"> & {
	children?: ReactNode;
	/** 항목 옆 보조 문구 (비활성 사유 등). 트리거 라벨과 분리해 표시한다 */
	hint?: string;
}) {
	return (
		<UiSelectItem
			className={partClass(ITEM_CLASS, className)}
			data-slot="select-item"
			{...props}
		>
			<UiSelectItemText className="truncate">{children}</UiSelectItemText>
			{hint && (
				<span className="text-faint-foreground type-caption1 shrink-0">
					({hint})
				</span>
			)}
			<UiSelectItemIndicator
				className="text-primary pointer-events-none absolute right-2.5 flex size-4 items-center justify-center"
				data-slot="select-item-indicator"
			>
				<CheckIcon aria-hidden className="size-4" />
			</UiSelectItemIndicator>
		</UiSelectItem>
	);
}

function SelectSeparator({
	className,
	...props
}: ComponentProps<typeof UiSelectSeparator>) {
	return (
		<UiSelectSeparator
			className={partClass(
				"bg-border pointer-events-none -mx-1 my-1 h-px",
				className,
			)}
			data-slot="select-separator"
			{...props}
		/>
	);
}

export {
	Select,
	SelectContent,
	SelectGroup,
	SelectItem,
	SelectLabel,
	SelectSeparator,
	SelectTrigger,
	SelectValue,
};
