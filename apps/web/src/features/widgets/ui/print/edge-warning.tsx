import { SAFE_MARGIN } from "@jwc/print-editor/document";
import type { Paper } from "@jwc/print-editor/document";
import { paperSize } from "@jwc/print-editor/paper";
import { reachesPaperEdge, withSafeMargin } from "@jwc/print-editor/printable";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { Button } from "@jwc/ui/components/button";

import { usePrintDocument, usePrintSession } from "./print-context";

/** 화면에는 다 보여도 종이에서는 가장자리가 잘린다는 것을 인쇄하기 전에 알린다 */
export function EdgeWarning() {
	const session = usePrintSession();
	const cropped = usePrintDocument(reachesPaperEdge);
	return cropped ? (
		<Callout
			role="note"
			title="종이 가장자리가 잘려 인쇄될 수 있습니다"
			tone="warning"
		>
			<p className="text-pretty">
				프린터는 대개 가장자리 3~{SAFE_MARGIN}mm를 찍지 못합니다. 용지의 빨간
				점선 밖은 화면에 보여도 종이에 나오지 않을 수 있습니다.
			</p>
			<Button
				className="pointer-coarse:h-11"
				onClick={() => session.edit(withSafeMargin)}
				size="sm"
				variant="outline"
			>
				네 변에 {SAFE_MARGIN}mm 여백 두기
			</Button>
		</Callout>
	) : null;
}

/** 프린터가 찍을 수 있는 자리의 경계. 화면에만 보이고 인쇄하지 않는다 */
export function PrintableEdge({ paper }: { paper: Paper }) {
	const { height, width } = paperSize(paper);
	const x = `${(SAFE_MARGIN / width) * 100}%`;
	const y = `${(SAFE_MARGIN / height) * 100}%`;
	return (
		<span
			aria-hidden
			className="border-destructive pointer-events-none absolute z-10 border border-dashed"
			style={{ bottom: y, left: x, right: x, top: y }}
		/>
	);
}
