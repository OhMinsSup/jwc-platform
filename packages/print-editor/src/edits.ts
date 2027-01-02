import {
	BOOKLET_GRIDS,
	bookletSides,
	fitsBooklet,
	foldedInHalf,
} from "./booklet";
import { mapPlacements, mapSlots, newPlacement, placementAt } from "./document";
import type {
	Arrange,
	ImageInfo,
	Paper,
	Placement,
	PrintDocument,
	Sheet,
	SlotRef,
} from "./document";
import { refitted } from "./geometry";
import type { Spot } from "./geometry";
import { placementsByImage } from "./image-order";
import { paperFor, turnedPaper } from "./orientation";
import { isPrintable, samePaper, slotCount, slotSize } from "./paper";
import { printedSheets } from "./printing";

/**
 * 문서 → 문서 편집 함수. 바뀔 것이 없으면 받은 문서를 그대로 돌려준다 (되돌리기 기록에 남지 않는다).
 */
type Slots = Sheet["slots"];

function filledSlots(count: number, slot: Placement | null): Slots {
	return Array.from({ length: count }, () => slot);
}

function appendSheets(
	document: PrintDocument,
	slotLists: readonly Slots[],
): PrintDocument {
	return {
		...document,
		nextSheetId: document.nextSheetId + slotLists.length,
		sheets: [
			...document.sheets,
			...slotLists.map((slots, index) => ({
				id: document.nextSheetId + index,
				slots,
			})),
		],
	};
}

function replaceSlots(
	document: PrintDocument,
	sheetId: number,
	change: (slots: Slots) => Slots,
): PrintDocument {
	return mapSlots(document, ({ id, slots }) =>
		id === sheetId ? change(slots) : slots,
	);
}

function firstEmptySlot({ sheets }: PrintDocument): SlotRef | null {
	for (const sheet of sheets) {
		const slot = sheet.slots.indexOf(null);
		if (slot !== -1) {
			return { sheetId: sheet.id, slot };
		}
	}
	return null;
}

/** 이미지 차례대로 소책자의 면을 다시 짠다. 이미지마다 한 편집은 지킨다 */
function bind(document: PrintDocument): PrintDocument {
	const pages = placementsByImage(document).map(
		([edited], image) => edited ?? newPlacement(image, document.fit),
	);
	return appendSheets({ ...document, sheets: [] }, bookletSides(pages));
}

/**
 * 칸에 이미지를 놓는다. 칸을 정하지 않으면 첫 빈 칸, 빈 칸도 없으면 새 장에 놓는다.
 * 소책자는 쪽 차례가 어긋나지 않게 새 장을 만들지 않는다.
 */
export function placeImage(
	document: PrintDocument,
	image: number,
	at: SlotRef | null,
): PrintDocument {
	const target = at ?? firstEmptySlot(document);
	const placement = newPlacement(image, document.fit);
	if (target === null && document.arrange === "booklet") {
		return document;
	}
	if (target === null) {
		const rest = filledSlots(slotCount(document.paper) - 1, null);
		return appendSheets(document, [[placement, ...rest]]);
	}
	return replaceSlots(document, target.sheetId, (slots) =>
		slots.with(target.slot, placement),
	);
}

export function addImages(
	document: PrintDocument,
	images: readonly ImageInfo[],
): PrintDocument {
	if (images.length === 0) {
		return document;
	}
	const first = document.images.length;
	const added = { ...document, images: [...document.images, ...images] };
	if (document.arrange === "booklet") {
		return bind(added);
	}
	if (document.arrange === "sequence") {
		let next = added;
		for (const index of images.keys()) {
			next = placeImage(next, first + index, null);
		}
		return next;
	}
	return appendSheets(
		{ ...added, sheets: [...printedSheets(added)] },
		images.map((_, index) =>
			filledSlots(
				slotCount(document.paper),
				newPlacement(first + index, document.fit),
			),
		),
	);
}

/** 소책자는 나눔이 정해져 있어 이미지가 덜 잘리는 방향까지 골라 준다 */
function bookletPaper({ images, paper }: PrintDocument): Paper {
	const wide = turnedPaper(paper, "landscape");
	return foldedInHalf(
		paperFor({ ...wide, ...BOOKLET_GRIDS.landscape }, images),
	);
}

/** 모든 이미지를 처음부터 다시 놓는다. 칸마다 한 편집은 사라진다 (되돌리기로 복구) */
export function arrangeAll(
	document: PrintDocument,
	arrange: Arrange,
): PrintDocument {
	const empty = { ...document, arrange, images: [], sheets: [] };
	const paper = arrange === "booklet" ? bookletPaper(document) : document.paper;
	return addImages({ ...empty, paper }, document.images);
}

/** 보관함과 모든 칸에서 이미지를 뺀다. 그래서 빈 장이 되면 장도 없앤다 */
export function removeImage(
	document: PrintDocument,
	image: number,
): PrintDocument {
	const without = (slot: Placement | null) => {
		if (slot === null || slot.image === image) {
			return null;
		}
		return slot.image > image ? { ...slot, image: slot.image - 1 } : slot;
	};
	const next = {
		...document,
		images: document.images.toSpliced(image, 1),
		sheets: document.sheets.flatMap((sheet) => {
			const slots = sheet.slots.map(without);
			const emptied =
				slots.every((slot) => slot === null) &&
				sheet.slots.some((slot) => slot !== null);
			return emptied ? [] : [{ ...sheet, slots }];
		}),
	};
	return document.arrange === "booklet" ? bind(next) : next;
}

/** 한 이미지로만 채웠거나 일부러 비워 둔 장 */
function isUniform({ slots }: Sheet): boolean {
	return slots.every((slot) => slot?.image === slots[0]?.image);
}

function chunked(placements: readonly Placement[], count: number): Slots[] {
	const lists: Slots[] = [];
	for (let start = 0; start < placements.length; start += count) {
		const chunk = placements.slice(start, start + count);
		lists.push([...chunk, ...filledSlots(count - chunk.length, null)]);
	}
	return lists;
}

/** 같은 이미지로 채운 장과 비워 둔 장은 장수를 지키며 칸만 늘리거나 줄이고, 나머지는 차례를 지켜 다시 채운다 */
function reflow(document: PrintDocument, count: number): PrintDocument {
	const lists: Slots[] = [];
	let loose: Placement[] = [];
	const flush = () => {
		lists.push(...chunked(loose, count));
		loose = [];
	};
	for (const sheet of document.sheets) {
		if (document.arrange === "repeat" && isUniform(sheet)) {
			flush();
			lists.push(
				Array.from(
					{ length: count },
					(_, index) => sheet.slots[index % sheet.slots.length] ?? null,
				),
			);
		} else {
			loose.push(...sheet.slots.filter((slot) => slot !== null));
		}
	}
	flush();
	return appendSheets({ ...document, sheets: [] }, lists);
}

/** 칸 크기가 바뀌어도 빈틈이 없던 칸은 빈틈이 없게 한다 */
function refitAll(document: PrintDocument, previous: Paper): PrintDocument {
	const from = slotSize(previous);
	const to = slotSize(document.paper);
	if (from.width === to.width && from.height === to.height) {
		return document;
	}
	return mapPlacements(document, (placement, image) =>
		refitted(
			{ placement, spot: { frame: from, image } },
			{ placement, spot: { frame: to, image } },
		),
	);
}

/** 칸이 너무 작아지는 값과 소책자에 맞지 않는 나눔은 받지 않고 문서를 그대로 돌려준다 */
export function changePaper(
	document: PrintDocument,
	patch: Partial<Paper>,
): PrintDocument {
	const booklet = document.arrange === "booklet";
	const merged = { ...document.paper, ...patch };
	const paper = booklet ? foldedInHalf(merged) : merged;
	const usable = isPrintable(paper) && (!booklet || fitsBooklet(paper));
	if (!usable || samePaper(paper, document.paper)) {
		return document;
	}
	const next = refitAll({ ...document, paper }, document.paper);
	const count = slotCount(paper);
	return count === slotCount(document.paper) ? next : reflow(next, count);
}

export function turnPaper(
	document: PrintDocument,
	orientation: Paper["orientation"],
): PrintDocument {
	return orientation === document.paper.orientation
		? document
		: changePaper(document, turnedPaper(document.paper, orientation));
}

export function changePlacement(
	document: PrintDocument,
	at: SlotRef,
	change: (placement: Placement, spot: Spot) => Placement,
): PrintDocument {
	const placement = placementAt(document, at);
	const image = document.images[placement?.image ?? -1];
	if (!(placement && image)) {
		return document;
	}
	const spot = { frame: slotSize(document.paper), image };
	return replaceSlots(document, at.sheetId, (slots) =>
		slots.with(at.slot, change(placement, spot)),
	);
}

export function clearSlot(document: PrintDocument, at: SlotRef): PrintDocument {
	return placementAt(document, at) === null
		? document
		: replaceSlots(document, at.sheetId, (slots) => slots.with(at.slot, null));
}

/** 한 칸의 이미지와 편집을 같은 장의 모든 칸에 그대로 쓴다 */
export function fillSheet(document: PrintDocument, at: SlotRef): PrintDocument {
	const placement = placementAt(document, at);
	return placement === null
		? document
		: replaceSlots(document, at.sheetId, (slots) =>
				filledSlots(slots.length, placement),
			);
}

export function addSheet(document: PrintDocument): PrintDocument {
	return appendSheets(document, [filledSlots(slotCount(document.paper), null)]);
}

export function duplicateSheet(
	document: PrintDocument,
	sheetId: number,
): PrintDocument {
	const index = document.sheets.findIndex(({ id }) => id === sheetId);
	const source = document.sheets[index];
	if (!source) {
		return document;
	}
	const copy = { ...source, id: document.nextSheetId };
	return {
		...document,
		nextSheetId: document.nextSheetId + 1,
		sheets: document.sheets.toSpliced(index + 1, 0, copy),
	};
}

export function removeSheet(
	document: PrintDocument,
	sheetId: number,
): PrintDocument {
	return {
		...document,
		sheets: document.sheets.filter(({ id }) => id !== sheetId),
	};
}

/** 장의 차례를 한 칸 앞(-1)이나 뒤(1)로 옮긴다 */
export function moveSheet(
	document: PrintDocument,
	sheetId: number,
	step: -1 | 1,
): PrintDocument {
	const index = document.sheets.findIndex(({ id }) => id === sheetId);
	const sheet = document.sheets[index];
	const target = index + step;
	if (!sheet || target < 0 || target >= document.sheets.length) {
		return document;
	}
	return {
		...document,
		sheets: document.sheets.toSpliced(index, 1).toSpliced(target, 0, sheet),
	};
}
