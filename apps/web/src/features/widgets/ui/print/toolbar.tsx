import { turnPaper } from "@jwc/print-editor/edits";
import { otherOrientation } from "@jwc/print-editor/orientation";
import { isDuplex, paperCount } from "@jwc/print-editor/printing";
import { Button } from "@jwc/ui/components/button";
import { Toolbar, ToolbarButton } from "@jwc/ui/components/toolbar";
import { Printer, Redo2, RotateCwSquare, Undo2 } from "lucide-react";

import { BackToLabs } from "../back-to-labs";
import { HelpDialog } from "./help-dialog";
import {
	usePrintDocument,
	usePrintSession,
	usePrintState,
} from "./print-context";
import type { PrintState } from "./print-state";

const STATUS_TEXT: Record<PrintState["status"], string> = {
	failed: "이 기기에 저장하지 못했습니다",
	loading: "불러오는 중",
	saved: "이 기기에 저장됨",
	saving: "저장 중",
};

const UNSAVED_TEXT: Record<NonNullable<PrintState["unsaved"]>, string> = {
	moved: "다른 탭에서 열어 여기서는 저장하지 않습니다",
	unread: "저장한 작업을 읽지 못했습니다. 새로고침해주세요",
};

export function EditorToolbar({ title }: { title: string }) {
	const status = usePrintState((state) => state.status);
	const unsaved = usePrintState((state) => state.unsaved);
	const papers = usePrintDocument(paperCount);
	const duplex = usePrintDocument(isDuplex);
	const amount = papers > 0 ? `${duplex ? "양면 " : ""}${papers}장 ` : "";
	return (
		<Toolbar
			aria-label="편집 도구"
			className="bg-background/85 border-rule max-lg:cramped:hidden border-b py-2 backdrop-blur max-lg:shrink-0 max-lg:pt-[calc(0.5rem+env(safe-area-inset-top))] max-lg:pr-[max(0.5rem,env(safe-area-inset-right))] max-lg:pl-[max(0.5rem,env(safe-area-inset-left))] max-sm:gap-0 lg:sticky lg:top-16 lg:z-20"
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
					status === "failed" || unsaved
						? "text-destructive-ink type-label2 ml-2 min-w-0"
						: "text-muted-foreground type-label2 ml-2 max-sm:sr-only"
				}
			>
				{unsaved ? UNSAVED_TEXT[unsaved] : STATUS_TEXT[status]}
			</p>
			<ToolbarButton
				aria-label={`${amount}인쇄하기`}
				disabled={papers === 0}
				onClick={() => window.print()}
				render={<Button className="ml-auto pointer-coarse:h-11" />}
			>
				<Printer aria-hidden />
				<span className="max-sm:hidden">{amount}인쇄하기</span>
				<span className="sm:hidden">인쇄</span>
			</ToolbarButton>
		</Toolbar>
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
		<ToolbarButton
			aria-label="용지 돌리기"
			disabled={empty}
			onClick={handleTurn}
			render={
				<Button
					className="pointer-coarse:size-11"
					size="icon"
					variant="ghost"
				/>
			}
			title="용지 돌리기"
		>
			<RotateCwSquare aria-hidden />
		</ToolbarButton>
	);
}

function HistoryButtons() {
	const session = usePrintSession();
	const canUndo = usePrintState(({ history }) => history.past.length > 0);
	const canRedo = usePrintState(({ history }) => history.future.length > 0);
	return (
		<>
			<ToolbarButton
				aria-label="되돌리기"
				disabled={!canUndo}
				onClick={() => session.undo()}
				render={
					<Button
						className="pointer-coarse:size-11"
						size="icon"
						variant="ghost"
					/>
				}
			>
				<Undo2 aria-hidden />
			</ToolbarButton>
			<ToolbarButton
				aria-label="다시 실행"
				disabled={!canRedo}
				onClick={() => session.redo()}
				render={
					<Button
						className="pointer-coarse:size-11"
						size="icon"
						variant="ghost"
					/>
				}
			>
				<Redo2 aria-hidden />
			</ToolbarButton>
		</>
	);
}
