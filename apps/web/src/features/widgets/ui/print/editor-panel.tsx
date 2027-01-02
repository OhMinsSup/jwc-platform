import type { PrintDocument } from "@jwc/print-editor/document";
import { Button } from "@jwc/ui/components/button";
import { ScrollArea } from "@jwc/ui/components/scroll-area";
import { RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

import { usePrintDocument, usePrintSession } from "./print-context";

type Edit = (document: PrintDocument) => PrintDocument;

/** 설정 한 묶음. 담은 상자보다 길면 이 안에서만 스크롤된다 */
export function EditorPanel({
	children,
	description,
	reset,
	title,
}: {
	children?: ReactNode;
	description?: string;
	/** 이 묶음을 처음 값으로 되돌리는 편집 */
	reset?: Edit;
	title: string;
}) {
	return (
		<>
			<div className="max-lg:cramped:hidden flex shrink-0 items-start justify-between gap-2 px-4 pt-3 pb-2 max-lg:pt-1 max-lg:pr-14">
				<div className="min-w-0 space-y-0.5">
					<h2 className="type-headline2 font-semibold">{title}</h2>
					{description && (
						<p className="text-muted-foreground type-label2 line-clamp-1 wrap-anywhere">
							{description}
						</p>
					)}
				</div>
				{reset && <PanelReset reset={reset} title={title} />}
			</div>
			<ScrollArea contentClassName="space-y-5 px-4 pt-1 pb-5">
				{children}
			</ScrollArea>
		</>
	);
}

/** 묶음 전체를 처음 값으로. 되돌리기로 살릴 수 있어 묻지 않는다 */
function PanelReset({ reset, title }: { reset: Edit; title: string }) {
	const session = usePrintSession();
	const initial = usePrintDocument((doc) => reset(doc) === doc);
	return (
		<Button
			aria-label={`${title} 모두 초기화`}
			className="text-muted-foreground relative shrink-0 after:absolute after:-inset-2"
			disabled={initial}
			onClick={() => session.edit(reset)}
			size="xs"
			variant="ghost"
		>
			<RotateCcw aria-hidden />
			초기화
		</Button>
	);
}
