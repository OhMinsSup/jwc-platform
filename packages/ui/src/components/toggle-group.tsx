import { partClass } from "@jwc/ui/lib/utils";
import {
	Toggle as UiToggle,
	ToggleGroup as UiToggleGroup,
} from "@ui-sdk/react/toggle";
import type { ComponentProps } from "react";

function ToggleGroup<T extends string = string>({
	className,
	...props
}: ComponentProps<typeof UiToggleGroup<T>>) {
	return (
		<UiToggleGroup
			className={partClass("flex flex-wrap gap-2", className)}
			data-slot="toggle-group"
			{...props}
		/>
	);
}

function Toggle({ className, ...props }: ComponentProps<typeof UiToggle>) {
	return (
		<UiToggle
			className={partClass("", className)}
			data-slot="toggle"
			{...props}
		/>
	);
}

export { Toggle, ToggleGroup };
