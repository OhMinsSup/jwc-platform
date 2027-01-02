import { newPlacement } from "./document";
import type { Placement, PrintDocument } from "./document";

/** 이미지마다 놓인 배치를 용지 차례대로 모은다 */
export function placementsByImage({
	images,
	sheets,
}: PrintDocument): Placement[][] {
	const lists: Placement[][] = images.map(() => []);
	for (const { slots } of sheets) {
		for (const placement of slots) {
			if (placement) {
				lists[placement.image]?.push(placement);
			}
		}
	}
	return lists;
}

/**
 * 보관함에서 이미지의 차례를 옮긴다. 용지의 자리는 그대로 두고 새 차례의 이미지가 들어간다.
 * 칸마다 한 편집은 이미지를 따라간다.
 */
export function moveImage(
	document: PrintDocument,
	from: number,
	to: number,
): PrintDocument {
	const { images, sheets } = document;
	const inRange = [from, to].every((index) => index in images);
	if (from === to || !inRange) {
		return document;
	}
	const order = [...images.keys()].toSpliced(from, 1).toSpliced(to, 0, from);
	const edits = placementsByImage(document);
	const seen = images.map(() => 0);
	const arriving = (slot: Placement | null) => {
		if (slot === null) {
			return null;
		}
		const list = edits[order[slot.image] ?? -1] ?? [];
		const turn = seen[slot.image] ?? 0;
		seen[slot.image] = turn + 1;
		const edited =
			list[turn] ?? list[0] ?? newPlacement(slot.image, document.fit);
		return { ...edited, image: slot.image };
	};
	return {
		...document,
		images: order.flatMap((index) => images[index] ?? []),
		sheets: sheets.map((sheet) => ({
			...sheet,
			slots: sheet.slots.map(arriving),
		})),
	};
}
