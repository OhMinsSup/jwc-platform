import { partClass } from "@jwc/ui/lib/utils";
import {
	Tabs as UiTabs,
	TabsList as UiTabsList,
	TabsPanel as UiTabsPanel,
	TabsTab as UiTabsTab,
} from "@ui-sdk/react/tabs";
import { cva } from "class-variance-authority";
import type { VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";

const tabsListVariants = cva(
	"group/tabs-list text-muted-foreground inline-flex w-fit items-center justify-center rounded-xl p-1 group-data-horizontal/tabs:h-10 group-data-vertical/tabs:h-fit group-data-vertical/tabs:flex-col data-[variant=line]:rounded-none data-[variant=line]:p-0",
	{
		variants: {
			variant: {
				default: "bg-muted",
				line: "border-rule gap-1 border-b bg-transparent",
			},
		},
		defaultVariants: {
			variant: "default",
		},
	},
);

const TABS_TRIGGER_CLASS =
	"text-muted-foreground hover:text-foreground focus-visible:border-ring focus-visible:ring-ring-halo type-label1 relative inline-flex h-full flex-1 items-center justify-center gap-1.5 rounded-lg border border-transparent px-3 py-1 font-semibold whitespace-nowrap transition-all group-data-vertical/tabs:w-full group-data-vertical/tabs:justify-start focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-45 aria-disabled:pointer-events-none aria-disabled:opacity-45 group-data-[variant=default]/tabs-list:data-selected:shadow-elev-xs group-data-[variant=line]/tabs-list:data-selected:shadow-none data-selected:bg-card data-selected:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4";

function Tabs<T extends string = string>({
	className,
	orientation = "horizontal",
	...props
}: ComponentProps<typeof UiTabs<T>>) {
	return (
		<UiTabs
			className={partClass(
				"group/tabs flex gap-2 data-horizontal:flex-col",
				className,
			)}
			data-slot="tabs"
			orientation={orientation}
			{...props}
		/>
	);
}

function TabsList({
	className,
	variant = "default",
	...props
}: ComponentProps<typeof UiTabsList> & VariantProps<typeof tabsListVariants>) {
	return (
		<UiTabsList
			className={partClass(tabsListVariants({ variant }), className)}
			data-slot="tabs-list"
			data-variant={variant}
			{...props}
		/>
	);
}

function TabsTrigger({
	className,
	...props
}: ComponentProps<typeof UiTabsTab>) {
	return (
		<UiTabsTab
			className={partClass(TABS_TRIGGER_CLASS, className)}
			data-slot="tabs-trigger"
			{...props}
		/>
	);
}

function TabsContent({
	className,
	...props
}: ComponentProps<typeof UiTabsPanel>) {
	return (
		<UiTabsPanel
			className={partClass("flex-1 text-sm outline-none", className)}
			data-slot="tabs-content"
			{...props}
		/>
	);
}

export { Tabs, TabsContent, TabsList, TabsTrigger, tabsListVariants };
