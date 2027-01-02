import type { PrintDocument } from "@jwc/print-editor/document";
import { guideLines } from "@jwc/print-editor/guides";
import { paperSize } from "@jwc/print-editor/paper";

const AXES = [
	{ axis: "x", className: "inset-y-0 border-l", edge: "left", side: "width" },
	{ axis: "y", className: "inset-x-0 border-t", edge: "top", side: "height" },
] as const;

/** 자르거나 접을 자리의 점선. 화면과 인쇄물이 같은 비율로 그린다 */
export function GuideMarks({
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
