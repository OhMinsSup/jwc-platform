import { z } from "zod";

/** 편집할 수 있는 값의 범위. 길이는 mm, 각도는 도 */
export const LIMITS = {
	columns: { max: 6, min: 1 },
	gap: { max: 50, min: 0 },
	margin: { max: 50, min: 0 },
	offset: { max: 300, min: -300 },
	rows: { max: 8, min: 1 },
	zoom: { max: 10, min: 0.1 },
} as const;

function within({ max, min }: { max: number; min: number }) {
	return z.number().min(min).max(max);
}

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
});

const placementSchema = z.object({
	/** cover: 칸을 꽉 채움, contain: 이미지 전체를 보임 */
	fit: z.enum(["cover", "contain"]),
	/** images에서의 자리 */
	image: z.number().int().nonnegative(),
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
	 * booklet: 반으로 접으면 이미지 차례가 쪽 차례가 되게
	 */
	arrange: z.enum(["repeat", "sequence", "booklet"]),
	/** 이어지는 두 면을 종이 한 장의 앞뒤로 본다 */
	duplex: z.boolean().default(false),
	images: z.array(imageSchema),
	nextSheetId: z.number().int(),
	paper: paperSchema,
	sheets: z.array(sheetSchema),
});

export type PrintDocument = z.infer<typeof documentSchema>;
export type Arrange = PrintDocument["arrange"];
export type ImageInfo = z.infer<typeof imageSchema>;
export type Paper = z.infer<typeof paperSchema>;
export type Placement = z.infer<typeof placementSchema>;
export type Sheet = z.infer<typeof sheetSchema>;

export interface SlotRef {
	sheetId: number;
	slot: number;
}

export const EMPTY_DOCUMENT: PrintDocument = {
	arrange: "repeat",
	duplex: false,
	images: [],
	nextSheetId: 1,
	paper: {
		columns: 2,
		gapX: 0,
		gapY: 0,
		margin: { bottom: 0, left: 0, right: 0, top: 0 },
		orientation: "landscape",
		rows: 1,
	},
	sheets: [],
};

export function newPlacement(image: number): Placement {
	return {
		fit: "cover",
		image,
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

/** 이미지가 하나라도 놓인 장 */
export function filledSheets({ sheets }: PrintDocument): Sheet[] {
	return sheets.filter(({ slots }) => slots.some((slot) => slot !== null));
}

/** 문서 안에서 칸 하나를 가리키는 글자 */
export function slotKey({ sheetId, slot }: SlotRef): string {
	return `${sheetId}:${slot}`;
}
