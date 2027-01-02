import { EMPTY_DOCUMENT, LIMITS } from "@jwc/print-editor/document";
import type {
	Arrange,
	ImageInfo,
	Paper,
	PrintDocument,
} from "@jwc/print-editor/document";
import { sortedByName } from "@jwc/print-editor/image-order";
import {
	firstSheetFrom,
	importImages,
	suggestedArrange,
} from "@jwc/print-editor/import";
import type { ImportSetup } from "@jwc/print-editor/import";
import { slotCount } from "@jwc/print-editor/paper";
import { Button } from "@jwc/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@jwc/ui/components/dialog";
import { useState } from "react";

import { ArrangeChoice } from "./arrange-choice";
import { Choice } from "./choice";
import { ORIENTATIONS } from "./choices";
import { ImportOrder } from "./import-order";
import { ImportPreview } from "./import-preview";
import { usePrintSession, usePrintState } from "./print-context";
import { ValueField } from "./value-field";

/** 올린 이미지의 순서와 놓는 법을 묻는다 */
export function ImportDialog() {
	const session = usePrintSession();
	const images = usePrintState((state) => state.incoming);
	const open = images.length > 0;
	const document = usePrintState((state) =>
		state.incoming.length > 0 ? state.history.present : null,
	);
	// 닫히는 동안에는 마지막으로 보인 내용을 그대로 둔다
	const [shown, setShown] = useState({ document: EMPTY_DOCUMENT, images });
	if (document && (shown.images !== images || shown.document !== document)) {
		setShown({ document, images });
	}
	return (
		<Dialog
			onOpenChange={(next) => {
				if (!next) {
					session.dropIncoming();
				}
			}}
			open={open}
		>
			<DialogContent className="flex max-h-[88dvh] flex-col gap-0 overflow-hidden p-0 data-sheet:overflow-hidden data-sheet:pb-0 sm:max-w-lg">
				{/* 이미지를 더 올리면 순서와 추천을 새로 잡는다 */}
				<ImportForm {...shown} key={shown.images.at(-1)?.id} />
			</DialogContent>
		</Dialog>
	);
}

const IMPORT_ORIENTATIONS = [
	{ label: "자동", value: "auto" },
	...ORIENTATIONS,
] as const;

function ImportForm({
	document: current,
	images,
}: {
	document: PrintDocument;
	images: readonly ImageInfo[];
}) {
	const session = usePrintSession();
	const [ordered, setOrdered] = useState(() => sortedByName(images));
	const [setup, setSetup] = useState<ImportSetup>({
		arrange: suggestedArrange(images.length),
		gap: null,
		orientation: "auto",
	});
	const fresh = current.images.length === 0;
	const placed = importImages(current, ordered, setup);
	return (
		<>
			<Header count={images.length} fresh={fresh} />
			<div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-6 pt-1 pb-5">
				<ImportPreview
					document={placed}
					first={firstSheetFrom(placed, current.images.length)}
				/>
				{images.length > 1 && (
					<ImportOrder
						onChange={setOrdered}
						ordered={ordered}
						picked={images}
					/>
				)}
				{fresh && (
					<SetupChoices
						onChange={setSetup}
						paper={placed.paper}
						setup={setup}
					/>
				)}
			</div>
			<Footer
				onCancel={() => session.dropIncoming()}
				onPlace={() =>
					session.placeIncoming((doc) => importImages(doc, ordered, setup))
				}
			/>
		</>
	);
}

function Header({ count, fresh }: { count: number; fresh: boolean }) {
	return (
		<div className="shrink-0 space-y-1 py-4 pr-14 pl-6">
			<DialogTitle>이미지 {count}장 놓기</DialogTitle>
			<DialogDescription>
				{fresh
					? "순서와 놓는 방법을 고르세요. 나중에 언제든 바꿀 수 있습니다."
					: "순서를 확인하세요. 지금 배치에 이어서 놓습니다."}
			</DialogDescription>
		</div>
	);
}

function SetupChoices({
	onChange,
	paper,
	setup,
}: {
	onChange: (setup: ImportSetup) => void;
	paper: Paper;
	setup: ImportSetup;
}) {
	return (
		<>
			<ArrangeChoice
				onChange={(arrange: Arrange) => onChange({ ...setup, arrange })}
				value={setup.arrange}
			/>
			<Choice
				choices={IMPORT_ORIENTATIONS}
				hint={
					setup.orientation === "auto"
						? "이미지가 가장 덜 잘리는 방향으로 놓습니다."
						: undefined
				}
				label="용지 방향"
				onChange={(orientation) => onChange({ ...setup, orientation })}
				value={setup.orientation}
			/>
			{slotCount(paper) > 1 && (
				<ValueField
					{...LIMITS.gap}
					label={slotCount(paper) === 2 ? "가운데 여백" : "이미지 사이 간격"}
					onChange={(gap) => onChange({ ...setup, gap })}
					step={1}
					unit="mm"
					value={paper.columns > 1 ? paper.gapX : paper.gapY}
				/>
			)}
		</>
	);
}

/** 이미지가 많아도 스크롤과 상관없이 늘 보이는 버튼 줄 */
function Footer({
	onCancel,
	onPlace,
}: {
	onCancel: () => void;
	onPlace: () => void;
}) {
	return (
		<div className="border-rule grid shrink-0 grid-cols-2 gap-2 border-t px-6 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] *:h-11">
			<Button onClick={onCancel} variant="outline">
				취소
			</Button>
			<Button onClick={onPlace}>용지에 놓기</Button>
		</div>
	);
}
