import { filledSheets } from "@jwc/print-editor/document";
import type { ImageInfo, Paper, Sheet } from "@jwc/print-editor/document";
import { paperSize, slotFrames } from "@jwc/print-editor/paper";
import { memo } from "react";
import { createPortal } from "react-dom";

import { usePrintDocument } from "./print-context";
import { frameStyle, PlacedImage } from "./sheet-page";

/**
 * 인쇄할 때만 쓰는 규칙. 편집기가 떠 있는 동안만 문서에 있어 다른 화면의 인쇄에는 영향을 주지 않는다.
 * 앱 화면은 모두 숨기고 body 바로 아래의 용지만 남긴다.
 */
function printCss(paper: Paper): string {
	const { height, width } = paperSize(paper);
	return `
@page { size: A4 ${paper.orientation}; margin: 0; }
.jwc-print-output { display: none; }
@media print {
	html, body { background: white !important; margin: 0 !important; min-height: 0 !important; padding: 0 !important; }
	body > :not(.jwc-print-output) { display: none !important; }
	.jwc-print-output { display: block; }
	.jwc-print-page { background: white; break-after: page; break-inside: avoid; height: ${height}mm; overflow: hidden; position: relative; print-color-adjust: exact; -webkit-print-color-adjust: exact; width: ${width}mm; }
	.jwc-print-page:last-child { break-after: auto; }
}`;
}

const PrintPage = memo(function PrintPage({
	images,
	paper,
	sheet,
}: {
	images: readonly ImageInfo[];
	paper: Paper;
	sheet: Sheet;
}) {
	return (
		<div className="jwc-print-page">
			{slotFrames(paper).map((frame, slot) => {
				const placement = sheet.slots[slot];
				const image = images[placement?.image ?? -1];
				return placement && image ? (
					<div
						className="absolute overflow-hidden"
						key={`${frame.left}:${frame.top}`}
						style={frameStyle(frame, paper)}
					>
						<PlacedImage
							alt={image.name}
							frame={frame}
							image={image}
							placement={placement}
						/>
					</div>
				) : null;
			})}
		</div>
	);
});

/** 빈 장을 뺀 인쇄물. 화면에는 보이지 않고 인쇄할 때만 나온다 */
export function PrintOutput() {
	const document = usePrintDocument((doc) => doc);
	const { images, paper } = document;
	const printed = filledSheets(document);
	if (printed.length === 0) {
		return null;
	}
	return createPortal(
		<div className="jwc-print-output">
			<style>{printCss(paper)}</style>
			{printed.map((sheet) => (
				<PrintPage images={images} key={sheet.id} paper={paper} sheet={sheet} />
			))}
		</div>,
		window.document.body,
	);
}
