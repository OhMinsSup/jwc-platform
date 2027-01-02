import type { PrintDocument } from "@jwc/print-editor/document";
import { guideLines } from "@jwc/print-editor/guides";
import { paperSize } from "@jwc/print-editor/paper";
import { useMemo } from "react";
import type { ReactNode } from "react";

import { usePrintDocument } from "./print-context";

const AXES = [
	{ axis: "x", className: "inset-y-0 border-l", edge: "left", side: "width" },
	{ axis: "y", className: "inset-x-0 border-t", edge: "top", side: "height" },
] as const;

/** 자르거나 접을 자리의 점선. 화면과 인쇄물이 같은 비율로 그린다 */
function GuideMarks({
	document,
}: {
	document: Pick<PrintDocument, "arrange" | "paper">;
}) {
	const page = paperSize(document.paper);
	const lines = guideLines(document);
	return AXES.flatMap(({ axis, className, edge, side }) =>
		lines[axis].map((at) => (
			<span
				aria-hidden
				className={`pointer-events-none absolute z-10 border-dashed border-neutral-500 ${className}`}
				key={`${axis}:${at}`}
				style={{ [edge]: `${(at / page[side]) * 100}%` }}
			/>
		)),
	);
}

/** 고른 대로의 점선. 장마다 같은 참조를 써야 memo한 장이 다시 그려지지 않는다 */
export function useGuideMarks(): ReactNode {
	const arrange = usePrintDocument((doc) => doc.arrange);
	const paper = usePrintDocument((doc) => doc.paper);
	const shown = usePrintDocument((doc) => doc.guides);
	return useMemo(
		() => (shown ? <GuideMarks document={{ arrange, paper }} /> : null),
		[arrange, paper, shown],
	);
}
