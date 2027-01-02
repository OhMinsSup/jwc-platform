import { turnPaper } from "@jwc/print-editor/edits";
import { otherOrientation } from "@jwc/print-editor/orientation";
import { isDuplex, paperCount } from "@jwc/print-editor/printing";
import { Button } from "@jwc/ui/components/button";
import { Printer, Redo2, RotateCwSquare, Undo2 } from "lucide-react";

import { BackToLabs } from "../back-to-labs";
import { HelpDialog } from "./help-dialog";
import {
	usePrintDocument,
	usePrintSession,
	usePrintState,
} from "./print-context";
import type { PrintState } from "./print-session";

const STATUS_TEXT: Record<PrintState["status"], string> = {
	failed: "이 기기에 저장하지 못했습니다",
	loading: "불러오는 중",
	saved: "이 기기에 저장됨",
	saving: "저장 중",
};

export function Toolbar({ title }: { title: string }) {
	const status = usePrintState((state) => state.status);
	const papers = usePrintDocument(paperCount);
	const duplex = usePrintDocument(isDuplex);
	const amount = papers > 0 ? `${duplex ? "양면 " : ""}${papers}장 ` : "";
	return (
		<section
			aria-label="편집 도구"
			className="bg-background/85 border-rule max-lg:cramped:hidden flex items-center gap-1 border-b py-2 backdrop-blur max-lg:shrink-0 max-lg:pt-[calc(0.5rem+env(safe-area-inset-top))] max-lg:pr-[max(0.5rem,env(safe-area-inset-right))] max-lg:pl-[max(0.5rem,env(safe-area-inset-left))] max-sm:gap-0 lg:sticky lg:top-16 lg:z-20"
		>
			<div className="lg:hidden">
				<h1 className="sr-only">{title}</h1>
				<BackToLabs compact label="Labs 목록" />
			</div>
			<HistoryButtons />
			<TurnButton />
			<HelpDialog />
			<p
				className={
					status === "failed"
						? "text-destructive-ink type-label2 ml-2 min-w-0"
						: "text-muted-foreground type-label2 ml-2 max-sm:sr-only"
				}
			>
				{STATUS_TEXT[status]}
			</p>
			<Button
				aria-label={`${amount}인쇄하기`}
				className="ml-auto pointer-coarse:h-11"
				disabled={papers === 0}
				onClick={() => window.print()}
			>
				<Printer aria-hidden />
				<span className="max-sm:hidden">{amount}인쇄하기</span>
				<span className="sm:hidden">인쇄</span>
			</Button>
		</section>
	);
}

/** 용지를 가로·세로로 돌린다. 칸 나눔과 이미지 순서는 그대로 따라간다 */
function TurnButton() {
	const session = usePrintSession();
	const empty = usePrintDocument((doc) => doc.images.length === 0);
	const handleTurn = () =>
		session.edit((doc) =>
			turnPaper(doc, otherOrientation(doc.paper.orientation)),
		);
	return (
		<Button
			aria-label="용지 돌리기"
			className="pointer-coarse:size-11"
			disabled={empty}
			onClick={handleTurn}
			size="icon"
			title="용지 돌리기"
			variant="ghost"
		>
			<RotateCwSquare aria-hidden />
		</Button>
	);
}

function HistoryButtons() {
	const session = usePrintSession();
	const canUndo = usePrintState(({ history }) => history.past.length > 0);
	const canRedo = usePrintState(({ history }) => history.future.length > 0);
	return (
		<>
			<Button
				aria-label="되돌리기"
				className="pointer-coarse:size-11"
				disabled={!canUndo}
				onClick={() => session.undo()}
				size="icon"
				variant="ghost"
			>
				<Undo2 aria-hidden />
			</Button>
			<Button
				aria-label="다시 실행"
				className="pointer-coarse:size-11"
				disabled={!canRedo}
				onClick={() => session.redo()}
				size="icon"
				variant="ghost"
			>
				<Redo2 aria-hidden />
			</Button>
		</>
	);
}
