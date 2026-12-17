import { partClass } from "@jwc/ui/lib/utils";
import {
	SegmentedControl as UiSegmentedControl,
	SegmentedControlItem as UiSegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import type { ComponentProps } from "react";

const ROOT_CLASS = "bg-muted inline-flex max-w-full gap-1 rounded-xl p-1";

const ITEM_CLASS =
	"text-muted-foreground hover:text-foreground focus-visible:ring-ring-halo data-checked:bg-card data-checked:text-foreground data-checked:shadow-elev-xs type-label1 inline-flex h-8 min-w-0 items-center justify-center rounded-lg px-2.5 font-semibold whitespace-nowrap transition-all outline-none select-none focus-visible:ring-3 disabled:pointer-events-none disabled:opacity-45 sm:px-3";

function SegmentedControlRoot<T extends string = string>({
	className,
	...props
}: ComponentProps<typeof UiSegmentedControl<T>>) {
	return (
		<UiSegmentedControl
			className={partClass(ROOT_CLASS, className)}
			data-slot="segmented-control"
			{...props}
		/>
	);
}

function SegmentedControlItem({
	className,
	...props
}: ComponentProps<typeof UiSegmentedControlItem>) {
	return (
		<UiSegmentedControlItem
			className={partClass(ITEM_CLASS, className)}
			data-slot="segmented-control-item"
			{...props}
		/>
	);
}

export { SegmentedControlItem, SegmentedControlRoot };
