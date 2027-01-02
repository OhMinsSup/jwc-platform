import { imageOf } from "@jwc/print-editor/document";
import type { ImageInfo, Paper, Sheet } from "@jwc/print-editor/document";
import { addSheet } from "@jwc/print-editor/edits";
import { paperSize, slotFrames } from "@jwc/print-editor/paper";
import { reachesPaperEdge } from "@jwc/print-editor/printable";
import { isDuplex, sheetName } from "@jwc/print-editor/printing";
import { EmptyState } from "@jwc/ui-patterns/components/empty-state";
import { Button } from "@jwc/ui/components/button";
import { FileInputTrigger } from "@jwc/ui/components/file-input";
import { Images, Plus } from "lucide-react";
import { memo, useMemo } from "react";
import type { ReactNode } from "react";

import { PrintableEdge } from "./edge-warning";
import { useGuideMarks } from "./guide-marks";
import {
	usePrintDocument,
	usePrintSession,
	usePrintState,
} from "./print-context";
import { SheetActions } from "./sheet-actions";
import { SlotButton } from "./slot-button";

interface SheetCardProps {
	images: readonly ImageInfo[];
	index: number;
	/** 용지 위에 겹쳐 그리는 점선 */
	marks: ReactNode;
	name: string;
	paper: Paper;
	selectedSlot: number | null;
	sheet: Sheet;
	total: number;
}

/** 끄는 동안 바뀌지 않은 장은 다시 그리지 않는다 */
const SheetCard = memo(function SheetCard({
	images,
	index,
	marks,
	name,
	paper,
	selectedSlot,
	sheet,
	total,
}: SheetCardProps) {
	const { height, width } = paperSize(paper);
	return (
		<li
			className={
				paper.orientation === "portrait" ? "mx-auto max-w-lg" : undefined
			}
		>
			<SheetActions
				index={index}
				name={name}
				sheetId={sheet.id}
				total={total}
			/>
			<div
				className="shadow-elev-sm relative bg-white"
				style={{ aspectRatio: `${width} / ${height}` }}
			>
				{slotFrames(paper).map((frame, slot) => {
					const placement = sheet.slots[slot] ?? null;
					return (
						<SlotButton
							at={{ sheetId: sheet.id, slot }}
							frame={frame}
							image={imageOf(images, placement) ?? null}
							key={slot}
							label={`${name} ${slot + 1}번 칸`}
							paper={paper}
							placement={placement}
							selected={selectedSlot === slot}
						/>
					);
				})}
				{marks}
			</div>
		</li>
	);
});

/** 자르거나 접는 선과, 잘릴 이미지가 있을 때 프린터가 찍는 자리. 장마다 같은 참조를 쓴다 */
function useSheetMarks(paper: Paper): ReactNode {
	const guides = useGuideMarks();
	const cropped = usePrintDocument(reachesPaperEdge);
	return useMemo(
		() => (
			<>
				{guides}
				{cropped && <PrintableEdge paper={paper} />}
			</>
		),
		[cropped, guides, paper],
	);
}

export function Canvas() {
	const session = usePrintSession();
	const images = usePrintDocument((doc) => doc.images);
	const paper = usePrintDocument((doc) => doc.paper);
	const sheets = usePrintDocument((doc) => doc.sheets);
	const arrange = usePrintDocument((doc) => doc.arrange);
	const duplex = usePrintDocument(isDuplex);
	const selection = usePrintState((state) => state.selection);
	const marks = useSheetMarks(paper);
	return (
		<section
			aria-label="용지"
			className="bg-muted min-w-0 space-y-6 rounded-2xl p-3 sm:p-6"
		>
			{sheets.length === 0 ? (
				<EmptyCanvas />
			) : (
				<ol className="space-y-6">
					{sheets.map((sheet, index) => (
						<SheetCard
							images={images}
							index={index}
							key={sheet.id}
							marks={marks}
							name={sheetName(index, duplex)}
							paper={paper}
							selectedSlot={
								selection?.sheetId === sheet.id ? selection.slot : null
							}
							sheet={sheet}
							total={sheets.length}
						/>
					))}
				</ol>
			)}
			{images.length > 0 && arrange !== "booklet" && (
				<div className="text-center">
					<Button onClick={() => session.edit(addSheet)} variant="outline">
						<Plus aria-hidden />빈 장 추가
					</Button>
				</div>
			)}
		</section>
	);
}

function EmptyCanvas() {
	return (
		<EmptyState
			action={
				<FileInputTrigger render={<Button className="h-11" />}>
					파일 고르기
				</FileInputTrigger>
			}
			description="이미지를 고르거나, 컴퓨터에서는 창 어디에든 끌어다 놓으세요. 순서와 놓는 방법을 이어서 고릅니다."
			icon={Images}
			title="아직 용지가 없습니다"
		/>
	);
}
