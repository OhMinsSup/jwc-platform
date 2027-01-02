import type { PrintDocument, Quality } from "@jwc/print-editor/document";

import { Choice } from "./choice";
import {
	usePrintDocument,
	usePrintSession,
	usePrintState,
} from "./print-context";
import type { PrintSession } from "./print-session";
import type { PrintState } from "./print-state";

const QUALITIES = [
	{ label: "원본", value: "original" },
	{ label: "고화질", value: "high" },
	{ label: "보통", value: "medium" },
	{ label: "가볍게", value: "low" },
] as const;
const HINTS: Record<Quality, string> = {
	high: "300dpi에 맞춥니다. 종이에서는 원본과 거의 같습니다.",
	low: "150dpi에 맞춥니다. 작은 글자는 흐려질 수 있습니다.",
	medium: "200dpi에 맞춥니다. 안내지나 사진에 알맞습니다.",
	original: "올린 파일을 그대로 씁니다. 사진이 많으면 느려질 수 있습니다.",
};
const BYTES_PER_MB = 1_000_000;

function megabytes(bytes: number): string {
	return `${Math.max(0.1, bytes / BYTES_PER_MB).toFixed(1)}MB`;
}

/** 줄이는 중이면 남은 장수, 끝났으면 줄어든 용량 */
function resultText(
	{ images, quality }: PrintDocument,
	{ optimizing, renditions }: PrintState,
	bytesOf: PrintSession["bytesOf"],
): string | null {
	if (optimizing > 0) {
		return `이미지 바꾸는 중 · ${optimizing}장 남음`;
	}
	if (renditions.size === 0) {
		return images.length > 0 && quality !== "original"
			? "줄일 수 있는 이미지가 없어 원본을 그대로 씁니다."
			: null;
	}
	let before = 0;
	let after = 0;
	for (const { id } of images) {
		const original = bytesOf(id);
		before += original;
		after += renditions.get(id)?.bytes ?? original;
	}
	return `이미지 용량 ${megabytes(before)} → ${megabytes(after)}`;
}

/** 인쇄 화질. 올린 파일은 그대로 두고 쓰는 크기만 바꾸므로 언제든 되돌릴 수 있다 */
export function QualityChoice() {
	const session = usePrintSession();
	const quality = usePrintDocument((doc) => doc.quality);
	const result = usePrintState((state) =>
		resultText(state.history.present, state, session.bytesOf),
	);
	return (
		<div className="space-y-1.5">
			<Choice
				choices={QUALITIES}
				hint={HINTS[quality]}
				label="인쇄 화질"
				onChange={(next) => session.edit((doc) => ({ ...doc, quality: next }))}
				value={quality}
			/>
			<output className="text-muted-foreground type-caption1 block tabular-nums">
				{result}
			</output>
		</div>
	);
}
