import type { ImageInfo, Paper, Sheet } from "@jwc/print-editor/document";
import { addSheet } from "@jwc/print-editor/edits";
import { paperSize, slotFrames } from "@jwc/print-editor/paper";
import { isDuplex, sheetName } from "@jwc/print-editor/printing";
import { EmptyState } from "@jwc/ui-patterns/components/empty-state";
import { Button } from "@jwc/ui/components/button";
import { Images, Plus } from "lucide-react";
import { memo, useMemo } from "react";
import type { ReactNode } from "react";

import { GuideMarks } from "./guide-marks";
import {
	usePrintDocument,
	usePrintSession,
	usePrintState,
} from "./print-context";
import { CANVAS_ID } from "./reveal-canvas";
import { SheetActions } from "./sheet-actions";
import { SlotButton } from "./slot-button";

interface SheetCardProps {
	guides: ReactNode;
	images: readonly ImageInfo[];
	index: number;
	name: string;
	paper: Paper;
	selectedSlot: number | null;
	sheet: Sheet;
	total: number;
}

/** 끄는 동안 바뀌지 않은 장은 다시 그리지 않는다 */
const SheetCard = memo(function SheetCard({
	guides,
	images,
	index,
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
							image={images[placement?.image ?? -1] ?? null}
							key={`${frame.left}:${frame.top}`}
							label={`${name} ${slot + 1}번 칸`}
							paper={paper}
							placement={placement}
							selected={selectedSlot === slot}
						/>
					);
				})}
				{guides}
			</div>
		</li>
	);
});

/** 장마다 같은 점선을 쓴다. 참조가 같아야 memo한 장이 다시 그려지지 않는다 */
function useGuideMarks(): ReactNode {
	const arrange = usePrintDocument((doc) => doc.arrange);
	const paper = usePrintDocument((doc) => doc.paper);
	const shown = usePrintDocument((doc) => doc.guides);
	return useMemo(
		() => (shown ? <GuideMarks document={{ arrange, paper }} /> : null),
		[arrange, paper, shown],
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
	const guides = useGuideMarks();
	return (
		<section
			aria-label="용지"
			className="bg-muted min-w-0 space-y-6 rounded-2xl p-3 max-lg:-scroll-mt-12 max-lg:scroll-mb-[calc(40dvh+4rem)] sm:p-6"
			id={CANVAS_ID}
		>
			{sheets.length === 0 ? (
				<EmptyState
					description="이미지를 올리면 여기에 바로 놓입니다."
					icon={Images}
					title="아직 용지가 없습니다"
				/>
			) : (
				<ol className="space-y-6">
					{sheets.map((sheet, index) => (
						<SheetCard
							guides={guides}
							images={images}
							index={index}
							key={sheet.id}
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
