import { cn, partClass } from "@jwc/ui/lib/utils";
import {
	ScrollArea as UiScrollArea,
	ScrollAreaContent as UiScrollAreaContent,
	ScrollAreaScrollbar as UiScrollAreaScrollbar,
	ScrollAreaThumb as UiScrollAreaThumb,
	ScrollAreaViewport as UiScrollAreaViewport,
} from "@ui-sdk/react/scroll-area";
import type { ComponentProps, ReactNode } from "react";

const FADE_CLASS =
	"from-card pointer-events-none absolute inset-x-0 to-transparent";

/** 가려진 내용이 남은 만큼만 짙어지고, 끝에 닿으면 사라진다 */
function EdgeFades() {
	return (
		<>
			<div
				aria-hidden
				className={cn(
					FADE_CLASS,
					"top-0 h-[min(2rem,var(--scroll-area-overflow-y-start,0px))] bg-linear-to-b [--scroll-area-overflow-y-start:inherit]",
				)}
			/>
			<div
				aria-hidden
				className={cn(
					FADE_CLASS,
					"bottom-0 h-[min(2rem,var(--scroll-area-overflow-y-end,0px))] bg-linear-to-t [--scroll-area-overflow-y-end:inherit]",
				)}
			/>
		</>
	);
}

/** 세로로 넘치는 내용. 위아래에 더 있으면 가장자리를 흐리게 해 알린다 */
function ScrollArea({
	children,
	className,
	contentClassName,
	...props
}: Omit<ComponentProps<typeof UiScrollArea>, "children"> & {
	children: ReactNode;
	contentClassName?: string;
}) {
	return (
		<UiScrollArea
			className={partClass("relative flex min-h-0 flex-col", className)}
			data-slot="scroll-area"
			{...props}
		>
			<UiScrollAreaViewport
				className="min-h-0 overscroll-contain"
				data-slot="scroll-area-viewport"
			>
				<UiScrollAreaContent
					className={contentClassName}
					data-slot="scroll-area-content"
				>
					{children}
				</UiScrollAreaContent>
			</UiScrollAreaViewport>
			<EdgeFades />
			<UiScrollAreaScrollbar
				className="w-2 p-0.5"
				data-slot="scroll-area-scrollbar"
			>
				<UiScrollAreaThumb
					className="bg-pressed w-full rounded-full"
					data-slot="scroll-area-thumb"
				/>
			</UiScrollAreaScrollbar>
		</UiScrollArea>
	);
}

export { ScrollArea };
