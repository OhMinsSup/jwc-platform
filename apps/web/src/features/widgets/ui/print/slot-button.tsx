import type {
	ImageInfo,
	Paper,
	Placement,
	SlotRef,
} from "@jwc/print-editor/document";
import { placeImage } from "@jwc/print-editor/edits";
import type { Frame } from "@jwc/print-editor/paper";
import { cn } from "@jwc/ui/lib/utils";
import { Plus } from "lucide-react";

import { allowImageDrop, droppedImage } from "./image-drag";
import { usePrintSession } from "./print-context";
import { frameStyle, PlacedImage } from "./sheet-page";
import { useSlotGestures } from "./use-slot-gestures";

interface SlotButtonProps {
	at: SlotRef;
	frame: Frame;
	image: ImageInfo | null;
	/** 화면 낭독기가 읽는 자리 (예: "1장 2번 칸") */
	label: string;
	paper: Paper;
	placement: Placement | null;
	selected: boolean;
}

export function SlotButton(props: SlotButtonProps) {
	const { at, frame, image, label, paper, placement, selected } = props;
	const session = usePrintSession();
	const { ref, ...gestures } = useSlotGestures(props);
	return (
		<button
			{...gestures}
			aria-label={`${label}, ${image?.name ?? "비어 있음"}`}
			aria-pressed={selected}
			className={cn(
				"focus-visible:outline-ring absolute scroll-my-6 overflow-hidden focus-visible:z-20 focus-visible:outline-2",
				image ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
				selected && "touch-none",
			)}
			onDragOver={allowImageDrop}
			onDrop={(event) => {
				const dropped = droppedImage(event);
				if (dropped !== null) {
					session.edit((doc) => placeImage(doc, dropped, at));
					session.select(at);
				}
			}}
			ref={ref}
			style={frameStyle(frame, paper)}
			type="button"
		>
			{image && placement ? (
				<PlacedImage
					alt=""
					frame={frame}
					image={image}
					placement={placement}
					purpose="screen"
				/>
			) : (
				<span className="border-input text-muted-foreground absolute inset-1 flex items-center justify-center rounded-lg border border-dashed">
					<Plus aria-hidden className="size-5" />
				</span>
			)}
			{selected && (
				<span className="border-primary pointer-events-none absolute inset-0 border-2" />
			)}
		</button>
	);
}
