import type { ImageInfo, PrintDocument, Quality } from "./document";
import { printedSize } from "./geometry";
import { placementsByImage } from "./image-order";
import { slotSize } from "./paper";

interface Target {
	compression: number;
	dpi: number;
}

/** 화질마다 종이에서의 해상도(dpi)와 JPEG 압축 정도(0~1). 원본은 바꾸지 않는다 */
const TARGETS: Record<Exclude<Quality, "original">, Target> = {
	high: { compression: 0.92, dpi: 300 },
	low: { compression: 0.75, dpi: 150 },
	medium: { compression: 0.85, dpi: 200 },
};

const MM_PER_INCH = 25.4;
/** 크기를 조금 바꿀 때마다 다시 만들지 않게 가로를 이 단위로 올린다 (px) */
const WIDTH_STEP = 128;
/** 이만큼도 줄지 않으면 다시 압축해 화질만 잃으므로 원본을 쓴다 */
const WORTH_SHRINKING = 0.9;

/** 이미지 하나를 줄여 만들 크기와 압축 정도 */
export interface Rendition {
	compression: number;
	height: number;
	width: number;
}

/** 종이에 찍힐 가로(mm)에 맞춘 크기. 원본보다 키우지 않고, 줄일 것이 거의 없으면 null */
function renditionOf(
	image: ImageInfo,
	printedWidth: number,
	{ compression, dpi }: Target,
): Rendition | null {
	const needed = (printedWidth / MM_PER_INCH) * dpi;
	const width = Math.ceil(needed / WIDTH_STEP) * WIDTH_STEP;
	const height = Math.max(1, Math.round((image.height * width) / image.width));
	return width > 0 && width < image.width * WORTH_SHRINKING
		? { compression, height, width }
		: null;
}

/** 줄여 쓸 이미지(id)와 그 크기. 같은 이미지를 여러 번 놓았으면 가장 크게 찍히는 자리를 기준으로 한다 */
export function renditionPlan(
	document: PrintDocument,
): ReadonlyMap<string, Rendition> {
	const { images, paper, quality } = document;
	const plan = new Map<string, Rendition>();
	if (quality === "original") {
		return plan;
	}
	const frame = slotSize(paper);
	for (const [index, placements] of placementsByImage(document).entries()) {
		const image = images[index];
		if (image) {
			const widths = placements.map(
				(placement) => printedSize(placement, { frame, image }).width,
			);
			const made = renditionOf(image, Math.max(0, ...widths), TARGETS[quality]);
			if (made) {
				plan.set(image.id, made);
			}
		}
	}
	return plan;
}
