import { partClass } from "@jwc/ui/lib/utils";
import { Separator as UiSeparator } from "@ui-sdk/react/separator";
import type { ComponentProps } from "react";

function Separator({
	className,
	...props
}: ComponentProps<typeof UiSeparator>) {
	return (
		<UiSeparator
			className={partClass(
				"bg-rule shrink-0 data-horizontal:h-px data-horizontal:w-full data-vertical:h-full data-vertical:w-px",
				className,
			)}
			data-slot="separator"
			{...props}
		/>
	);
}

export { Separator };
