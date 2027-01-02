import type { Placement, PrintDocument } from "./document";

const BY_NAME = new Intl.Collator("ko", { numeric: true });

/** 이름에 든 숫자를 값으로 견준다 (2쪽이 10쪽보다 앞). 이름이 같으면 받은 순서를 지킨다 */
export function sortedByName<T extends { name: string }>(
	images: readonly T[],
): T[] {
	return images.toSorted((a, b) => BY_NAME.compare(a.name, b.name));
}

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
 * 이미지를 order의 차례로 다시 늘어놓는다. 용지의 자리는 그대로 두고 새 차례의 이미지가 들어간다.
 * 칸마다 한 편집은 이미지를 따라가고, 용지에 없던 이미지는 차례가 바뀌어도 용지에 나오지 않는다.
 */
function reorderImages(
	document: PrintDocument,
	order: readonly number[],
): PrintDocument {
	const { images, sheets } = document;
	if (order.every((from, to) => from === to)) {
		return document;
	}
	const edits = placementsByImage(document);
	const isPlaced = (image: number) => (edits[image]?.length ?? 0) > 0;
	const arrivals = [...order.keys()].filter((to) => isPlaced(order[to] ?? -1));
	/** 지금 놓인 이미지의 자리마다 새로 들어올 이미지의 자리 */
	const arrivalOf = images.map(() => -1);
	for (const [rank, image] of [...images.keys()].filter(isPlaced).entries()) {
		arrivalOf[image] = arrivals[rank] ?? -1;
	}
	const seen = images.map(() => 0);
	const arriving = (slot: Placement | null) => {
		if (slot === null) {
			return null;
		}
		const image = arrivalOf[slot.image] ?? -1;
		const list = edits[order[image] ?? -1] ?? [];
		const turn = seen[image] ?? 0;
		seen[image] = turn + 1;
		return { ...(list[turn] ?? list[0] ?? slot), image };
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

/** 보관함에서 이미지 하나의 차례를 옮긴다 */
export function moveImage(
	document: PrintDocument,
	from: number,
	to: number,
): PrintDocument {
	const { images } = document;
	return from in images && to in images
		? reorderImages(
				document,
				[...images.keys()].toSpliced(from, 1).toSpliced(to, 0, from),
			)
		: document;
}

export function sortImagesByName(document: PrintDocument): PrintDocument {
	return reorderImages(
		document,
		sortedByName(
			document.images.map(({ name }, index) => ({ index, name })),
		).map(({ index }) => index),
	);
}
