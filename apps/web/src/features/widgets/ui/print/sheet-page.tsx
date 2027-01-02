import { imageOf } from "@jwc/print-editor/document";
import type {
	ImageInfo,
	Paper,
	Placement,
	Sheet,
} from "@jwc/print-editor/document";
import { placedBox } from "@jwc/print-editor/geometry";
import { paperSize, slotFrames } from "@jwc/print-editor/paper";
import type { Frame } from "@jwc/print-editor/paper";
import type { CSSProperties } from "react";

import { useImageUrl } from "./print-context";
import type { ImageUse } from "./print-context";

function percent(value: number): string {
	return `${value * 100}%`;
}

/** 용지 안의 칸 자리. 길이를 모두 비율로 바꿔 화면과 인쇄물이 똑같이 그려진다 */
export function frameStyle(frame: Frame, paper: Paper): CSSProperties {
	const page = paperSize(paper);
	return {
		height: percent(frame.height / page.height),
		left: percent(frame.left / page.width),
		top: percent(frame.top / page.height),
		width: percent(frame.width / page.width),
	};
}

export function PlacedImage({
	alt,
	frame,
	image,
	placement,
	purpose,
}: {
	alt: string;
	frame: Frame;
	image: ImageInfo;
	placement: Placement;
	purpose: ImageUse;
}) {
	const url = useImageUrl(image.id, purpose);
	const box = placedBox(placement, { frame, image });
	return (
		<img
			alt={alt}
			className="pointer-events-none absolute max-w-none select-none"
			draggable={false}
			src={url}
			style={{
				height: percent(box.height),
				left: percent(box.centerX),
				top: percent(box.centerY),
				transform: `translate(-50%, -50%) rotate(${placement.rotation}deg) scaleX(${placement.mirrored ? -1 : 1})`,
				width: percent(box.width),
			}}
		/>
	);
}

/** 편집하지 않는 한 면의 이미지. 인쇄물과 미리보기가 함께 쓴다 */
export function SheetImages({
	images,
	paper,
	sheet,
}: {
	images: readonly ImageInfo[];
	paper: Paper;
	sheet: Sheet;
}) {
	return slotFrames(paper).map((frame, slot) => {
		const placement = sheet.slots[slot];
		const image = imageOf(images, placement);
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
					purpose="print"
				/>
			</div>
		) : null;
	});
}
