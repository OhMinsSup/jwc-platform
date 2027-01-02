import { mapPlacements, placementAt } from "./document";
import type { Fit, PrintDocument, SlotRef } from "./document";
import { adjusted, refitted } from "./geometry";
import { slotSize } from "./paper";

/** 모든 이미지의 맞춤을 바꾼다. 앞으로 놓는 이미지도 이 맞춤을 따른다 */
export function fitAll(document: PrintDocument, fit: Fit): PrintDocument {
	const frame = slotSize(document.paper);
	const next = fit === document.fit ? document : { ...document, fit };
	return mapPlacements(next, (placement, image) =>
		adjusted(placement, { fit, zoom: 1 }, { frame, image }),
	);
}

/** 놓인 이미지가 모두 쓰는 맞춤. 섞여 있으면 null */
export function commonFit({ fit, sheets }: PrintDocument): Fit | null {
	const placed = sheets.flatMap(({ slots }) =>
		slots.flatMap((slot) => slot?.fit ?? []),
	);
	const shared = placed[0] ?? fit;
	return placed.every((each) => each === shared) ? shared : null;
}

/** 한 칸의 맞춤·크기·위치·각도를 다른 모든 이미지에 쓴다. 이미지는 그대로 둔다 */
export function copyEditToAll(
	document: PrintDocument,
	at: SlotRef,
): PrintDocument {
	const source = placementAt(document, at);
	const sourceImage = document.images[source?.image ?? -1];
	if (!(source && sourceImage)) {
		return document;
	}
	const frame = slotSize(document.paper);
	const before = { placement: source, spot: { frame, image: sourceImage } };
	return mapPlacements(document, (placement, image) =>
		refitted(before, {
			placement: { ...source, image: placement.image },
			spot: { frame, image },
		}),
	);
}

/** 이미지와 장을 모두 비운다. 용지와 배치 설정은 남긴다 */
export function removeAllImages(document: PrintDocument): PrintDocument {
	return document.images.length === 0
		? document
		: { ...document, images: [], sheets: [] };
}
