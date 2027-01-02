import type { ImageInfo, Paper, Placement } from "@jwc/print-editor/document";
import { placedBox } from "@jwc/print-editor/geometry";
import { paperSize } from "@jwc/print-editor/paper";
import type { Frame } from "@jwc/print-editor/paper";
import type { CSSProperties } from "react";

import { usePrintSession } from "./print-context";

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
}: {
	alt: string;
	frame: Frame;
	image: ImageInfo;
	placement: Placement;
}) {
	const session = usePrintSession();
	const box = placedBox(placement, { frame, image });
	return (
		<img
			alt={alt}
			className="pointer-events-none absolute max-w-none select-none"
			draggable={false}
			src={session.urlOf(image.id)}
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
