import { POPOVER_SHEET_CLASS } from "@jwc/ui/lib/presentation";
import { cn, partClass } from "@jwc/ui/lib/utils";
import {
	Menu as UiMenu,
	MenuContent as UiMenuContent,
	MenuGroup as UiMenuGroup,
	MenuGroupLabel as UiMenuGroupLabel,
	MenuItem as UiMenuItem,
	MenuSeparator as UiMenuSeparator,
	MenuTrigger as UiMenuTrigger,
} from "@ui-sdk/react/menu";
import type { ComponentProps } from "react";

const CONTENT_CLASS = cn(
	"data-open:fade-in-0 data-open:zoom-in-95 data-closed:fade-out-0 data-closed:zoom-out-95 bg-popover text-popover-foreground border-border shadow-elev-lg data-closed:animate-out data-open:animate-in z-50 max-h-(--available-height) min-w-40 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-2xl border p-1.5 duration-100 outline-none",
	POPOVER_SHEET_CLASS,
);

const ITEM_CLASS =
	"group/dropdown-menu-item data-highlighted:bg-accent data-highlighted:text-accent-foreground focus:bg-accent focus:text-accent-foreground data-[variant=destructive]:text-destructive-ink data-[variant=destructive]:data-highlighted:bg-destructive-soft data-[variant=destructive]:data-highlighted:text-destructive-ink type-label1 relative flex cursor-default items-center gap-2 rounded-lg px-2.5 py-2 outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

function DropdownMenu({
	presentation = "auto",
	...props
}: ComponentProps<typeof UiMenu>) {
	return (
		<UiMenu data-slot="dropdown-menu" presentation={presentation} {...props} />
	);
}

function DropdownMenuTrigger(props: ComponentProps<typeof UiMenuTrigger>) {
	return <UiMenuTrigger data-slot="dropdown-menu-trigger" {...props} />;
}

function DropdownMenuContent({
	align = "start",
	side = "bottom",
	sideOffset = 4,
	className,
	...props
}: ComponentProps<typeof UiMenuContent>) {
	return (
		<UiMenuContent
			align={align}
			className={partClass(CONTENT_CLASS, className)}
			data-slot="dropdown-menu-content"
			side={side}
			sideOffset={sideOffset}
			{...props}
		/>
	);
}

function DropdownMenuGroup(props: ComponentProps<typeof UiMenuGroup>) {
	return <UiMenuGroup data-slot="dropdown-menu-group" {...props} />;
}

function DropdownMenuLabel({
	className,
	...props
}: ComponentProps<typeof UiMenuGroupLabel>) {
	return (
		<UiMenuGroupLabel
			className={partClass(
				"text-faint-foreground type-caption1 px-2.5 py-1 font-semibold",
				className,
			)}
			data-slot="dropdown-menu-label"
			{...props}
		/>
	);
}

function DropdownMenuItem({
	className,
	variant = "default",
	...props
}: ComponentProps<typeof UiMenuItem> & {
	variant?: "default" | "destructive";
}) {
	return (
		<UiMenuItem
			className={partClass(ITEM_CLASS, className)}
			data-slot="dropdown-menu-item"
			data-variant={variant}
			destructive={variant === "destructive"}
			{...props}
		/>
	);
}

function DropdownMenuSeparator({
	className,
	...props
}: ComponentProps<typeof UiMenuSeparator>) {
	return (
		<UiMenuSeparator
			className={partClass("bg-border -mx-1 my-1 h-px", className)}
			data-slot="dropdown-menu-separator"
			{...props}
		/>
	);
}

export {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuGroup,
	DropdownMenuItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
};
