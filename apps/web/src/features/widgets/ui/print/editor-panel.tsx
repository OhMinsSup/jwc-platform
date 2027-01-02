import { ScrollArea } from "@jwc/ui/components/scroll-area";
import type { ReactNode } from "react";

/** 설정 한 묶음. 담은 상자보다 길면 이 안에서만 스크롤된다 */
export function EditorPanel({
	children,
	description,
	title,
}: {
	children?: ReactNode;
	description?: string;
	title: string;
}) {
	return (
		<>
			<div className="max-lg:cramped:hidden shrink-0 space-y-0.5 px-4 pt-3 pb-2 max-lg:pt-1 max-lg:pr-14">
				<h2 className="type-headline2 font-semibold">{title}</h2>
				{description && (
					<p className="text-muted-foreground type-label2 line-clamp-1 wrap-anywhere">
						{description}
					</p>
				)}
			</div>
			<ScrollArea contentClassName="space-y-5 px-4 pt-1 pb-5">
				{children}
			</ScrollArea>
		</>
	);
}
