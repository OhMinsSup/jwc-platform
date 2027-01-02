import { partClass } from "@jwc/ui/lib/utils";
import {
	Toolbar as UiToolbar,
	ToolbarButton as UiToolbarButton,
} from "@ui-sdk/react/toolbar";
import type { ComponentProps } from "react";

function Toolbar({ className, ...props }: ComponentProps<typeof UiToolbar>) {
	return (
		<UiToolbar
			className={partClass("flex items-center gap-1", className)}
			data-slot="toolbar"
			{...props}
		/>
	);
}

/** 쓸 수 없는 버튼도 화살표 키로 지나갈 수 있게 disabled 대신 aria-disabled가 붙는다 */
function ToolbarButton({
	className,
	...props
}: ComponentProps<typeof UiToolbarButton>) {
	return (
		<UiToolbarButton
			className={partClass(
				"aria-disabled:pointer-events-none aria-disabled:opacity-45",
				className,
			)}
			data-slot="toolbar-button"
			{...props}
		/>
	);
}

export { Toolbar, ToolbarButton };
