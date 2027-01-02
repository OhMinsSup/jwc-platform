import { z } from "zod";

/** 편집할 수 있는 값의 범위. 길이는 mm, 각도는 도 */
export const LIMITS = {
	columns: { max: 8, min: 1 },
	gap: { max: 50, min: 0 },
	margin: { max: 50, min: 0 },
	offset: { max: 300, min: -300 },
	rows: { max: 8, min: 1 },
	zoom: { max: 10, min: 0.1 },
} as const;

/** 가정·사무실 프린터가 대개 찍지 못하는 종이 가장자리 (mm) */
export const SAFE_MARGIN = 5;

function within({ max, min }: { max: number; min: number }) {
	return z.number().min(min).max(max);
}

const fitSchema = z.enum(["cover", "contain"]);

const qualitySchema = z.enum(["original", "high", "medium", "low"]);

const paperSchema = z.object({
	columns: within(LIMITS.columns).int(),
	gapX: within(LIMITS.gap),
	gapY: within(LIMITS.gap),
	margin: z.object({
		bottom: within(LIMITS.margin),
		left: within(LIMITS.margin),
		right: within(LIMITS.margin),
		top: within(LIMITS.margin),
	}),
	orientation: z.enum(["landscape", "portrait"]),
	rows: within(LIMITS.rows).int(),
	size: z.enum(["A3", "A4", "A5", "Letter"]).default("A4"),
});

const placementSchema = z.object({
	/** cover: 칸을 꽉 채움, contain: 이미지 전체를 보임 */
	fit: fitSchema,
	/** images에서의 자리 */
	image: z.number().int().nonnegative(),
	/** 좌우로 뒤집음 */
	mirrored: z.boolean().default(false),
	/** 칸 가운데에서 이미지 가운데까지의 거리 (mm). 오른쪽·아래가 + */
	offsetX: z.number(),
	offsetY: z.number(),
	/** 시계 방향 각도. 0 이상 360 미만 */
	rotation: z.number().min(0).lt(360),
	/** fit으로 맞춘 크기에 곱하는 배율 */
	zoom: within(LIMITS.zoom),
});

const imageSchema = z.object({
	height: z.number().positive(),
	/** 이미지 파일을 찾는 열쇠 */
	id: z.string(),
	name: z.string(),
	width: z.number().positive(),
});

const sheetSchema = z.object({
	id: z.number().int(),
	slots: z.array(placementSchema.nullable()),
});

/**
 * 인쇄 편집기의 문서. 이 값 하나로 화면과 인쇄물이 정해지고, 브라우저에 그대로 저장한다.
 * 이미지 파일은 담지 않는다. 칸은 images에서의 자리로 이미지를 가리킨다.
 */
export const documentSchema = z.object({
	/**
	 * 이미지를 올릴 때 놓는 법. repeat: 한 면을 같은 이미지로 채움, sequence: 빈 칸에 차례대로,
	 * booklet: 반으로 접으면 이미지 차례가 쪽 차례가 되게. 비운 쪽은 빈 채로 둔다
	 */
	arrange: z.enum(["repeat", "sequence", "booklet"]),
	/** 이어지는 두 면을 종이 한 장의 앞뒤로 본다 */
	duplex: z.boolean().default(false),
	/** 새로 놓는 이미지의 맞춤 */
	fit: fitSchema.default("cover"),
	/** 자르거나 접을 자리에 점선을 함께 인쇄함 */
	guides: z.boolean().default(false),
	images: z.array(imageSchema),
	nextSheetId: z.number().int(),
	paper: paperSchema,
	/** 화면과 인쇄물에 쓰는 이미지의 화질. 올린 파일은 그대로 두므로 언제든 되돌릴 수 있다 */
	quality: qualitySchema.default("high"),
	sheets: z.array(sheetSchema),
});

export type PrintDocument = z.infer<typeof documentSchema>;
export type Arrange = PrintDocument["arrange"];
export type Fit = z.infer<typeof fitSchema>;
export type ImageInfo = z.infer<typeof imageSchema>;
export type Paper = z.infer<typeof paperSchema>;
export type Placement = z.infer<typeof placementSchema>;
export type Quality = z.infer<typeof qualitySchema>;
export type Sheet = z.infer<typeof sheetSchema>;

export interface SlotRef {
	sheetId: number;
	slot: number;
}

/** 새 작업의 처음 값. 고치지 않고 인쇄해도 이미지가 잘리지 않는다 */
export const EMPTY_DOCUMENT: PrintDocument = {
	arrange: "repeat",
	duplex: false,
	fit: "contain",
	guides: false,
	images: [],
	nextSheetId: 1,
	paper: {
		columns: 2,
		gapX: 0,
		gapY: 0,
		margin: {
			bottom: SAFE_MARGIN,
			left: SAFE_MARGIN,
			right: SAFE_MARGIN,
			top: SAFE_MARGIN,
		},
		orientation: "landscape",
		rows: 1,
		size: "A4",
	},
	quality: "high",
	sheets: [],
};

export function newPlacement(image: number, fit: Fit): Placement {
	return {
		fit,
		image,
		mirrored: false,
		offsetX: 0,
		offsetY: 0,
		rotation: 0,
		zoom: 1,
	};
}

export function placementAt(
	document: PrintDocument,
	ref: SlotRef | null,
): Placement | null {
	const sheet = document.sheets.find(({ id }) => id === ref?.sheetId);
	return sheet?.slots[ref?.slot ?? -1] ?? null;
}

const PLACEMENT_KEYS = placementSchema.keyof().options;

function sameSlot(a: Placement | null, b: Placement | null): boolean {
	return (
		a === b ||
		(a !== null &&
			b !== null &&
			PLACEMENT_KEYS.every((key) => a[key] === b[key]))
	);
}

/**
 * 장마다 칸을 바꾼다. 값이 그대로인 장과 문서는 받은 참조를 돌려주어
 * 되돌리기 기록에 남거나 다시 그려지지 않게 한다.
 */
export function mapSlots(
	document: PrintDocument,
	change: (sheet: Sheet) => Sheet["slots"],
): PrintDocument {
	const sheets = document.sheets.map((sheet) => {
		const slots = change(sheet);
		const same =
			slots.length === sheet.slots.length &&
			slots.every((slot, index) => sameSlot(slot, sheet.slots[index] ?? null));
		return same ? sheet : { ...sheet, slots };
	});
	return sheets.every((sheet, index) => sheet === document.sheets[index])
		? document
		: { ...document, sheets };
}

/** 놓인 배치를 모두 바꾼다. 장과 칸의 자리는 그대로 둔다 */
export function mapPlacements(
	document: PrintDocument,
	change: (placement: Placement, image: ImageInfo) => Placement,
): PrintDocument {
	const changed = (placement: Placement | null) => {
		const image = imageOf(document.images, placement);
		return placement && image ? change(placement, image) : placement;
	};
	return mapSlots(document, ({ slots }) => slots.map(changed));
}

/** 칸에 놓인 이미지. 빈 칸이면 undefined */
export function imageOf(
	images: readonly ImageInfo[],
	placement: Placement | null | undefined,
): ImageInfo | undefined {
	return placement ? images[placement.image] : undefined;
}

/** 이미지가 하나라도 놓인 장 */
export function filledSheets({ sheets }: PrintDocument): Sheet[] {
	return sheets.filter(({ slots }) => slots.some((slot) => slot !== null));
}

/** 문서 안에서 칸 하나를 가리키는 글자 */
export function slotKey({ sheetId, slot }: SlotRef): string {
	return `${sheetId}:${slot}`;
}
