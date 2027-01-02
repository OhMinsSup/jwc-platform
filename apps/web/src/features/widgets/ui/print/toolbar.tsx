import { isDuplex, paperCount } from "@jwc/print-editor/printing";
import { Button } from "@jwc/ui/components/button";
import { Printer, Redo2, Undo2 } from "lucide-react";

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

export function Toolbar() {
	const status = usePrintState((state) => state.status);
	const papers = usePrintDocument(paperCount);
	const duplex = usePrintDocument(isDuplex);
	return (
		<section
			aria-label="편집 도구"
			className="bg-background/85 border-rule sticky top-16 z-20 flex items-center gap-1 border-b py-2 backdrop-blur max-lg:top-0"
		>
			<HistoryButtons />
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
				className="ml-auto pointer-coarse:h-11"
				disabled={papers === 0}
				onClick={() => window.print()}
			>
				<Printer aria-hidden />
				{papers > 0 && `${duplex ? "양면 " : ""}${papers}장 `}
				인쇄하기
			</Button>
		</section>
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
