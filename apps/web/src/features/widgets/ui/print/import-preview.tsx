import type { PrintDocument } from "@jwc/print-editor/document";
import { paperSize } from "@jwc/print-editor/paper";
import { isDuplex, sheetName } from "@jwc/print-editor/printing";

import { SheetImages } from "./sheet-page";

/** 큰 이미지를 한꺼번에 그리지 않게 앞쪽 몇 면만 보인다 */
const MAX_SHEETS = 6;

/** 고른 대로 놓았을 때의 면. 새 이미지가 처음 놓이는 면(first)부터 보인다 */
export function ImportPreview({
	document,
	first,
}: {
	document: PrintDocument;
	first: number;
}) {
	const { height, width } = paperSize(document.paper);
	const duplex = isDuplex(document);
	const shown = document.sheets.slice(first, first + MAX_SHEETS);
	const hidden = document.sheets.length - first - shown.length;
	return (
		<div className="bg-muted rounded-xl p-3">
			<ol
				aria-label="미리보기"
				className="flex gap-3 overflow-x-auto overscroll-x-contain"
			>
				{shown.map((sheet, index) => (
					<li className="shrink-0 space-y-1" key={sheet.id}>
						<div
							className="shadow-elev-sm relative h-24 overflow-hidden bg-white"
							style={{ aspectRatio: `${width} / ${height}` }}
						>
							<SheetImages
								images={document.images}
								paper={document.paper}
								sheet={sheet}
							/>
						</div>
						<p className="text-muted-foreground type-caption1 text-center">
							{sheetName(first + index, duplex)}
						</p>
					</li>
				))}
				{hidden > 0 && (
					<li className="text-muted-foreground type-label2 flex shrink-0 items-center px-2">
						외 {hidden}면
					</li>
				)}
			</ol>
		</div>
	);
}
