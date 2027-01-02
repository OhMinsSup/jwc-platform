import type { Placement } from "./document";
import type { Size } from "./paper";

/** 배치가 놓이는 조건: 이미지의 픽셀 크기와 칸의 크기(mm) */
export interface Spot {
	frame: Size;
	image: Size;
}

interface Point {
	x: number;
	y: number;
}

const MM_PER_INCH = 25.4;
const FULL_TURN = 360;
/** 계산 오차로 보는 길이 (mm) */
const TOLERANCE = 0.001;

/** 돌린 상자를 감싸는 똑바른 상자. 칸을 이미지 방향에서 볼 때도 같은 식이다 */
function boundsOf({ height, width }: Size, rotation: number): Size {
	const radians = (rotation * Math.PI) / 180;
	const cos = Math.abs(Math.cos(radians));
	const sin = Math.abs(Math.sin(radians));
	return {
		height: width * sin + height * cos,
		width: width * cos + height * sin,
	};
}

/** 이미지 1px이 종이에서 차지하는 길이(mm). 기울여도 cover는 빈틈이 없고 contain은 잘리지 않는다 */
function scaleOf(placement: Placement, { frame, image }: Spot): number {
	const needed = boundsOf(frame, placement.rotation);
	const bounds = boundsOf(image, placement.rotation);
	const fitted =
		placement.fit === "cover"
			? Math.max(needed.width / image.width, needed.height / image.height)
			: Math.min(frame.width / bounds.width, frame.height / bounds.height);
	return fitted * placement.zoom;
}

/** 종이에 찍히는 이미지 크기(mm). 돌리기 전 기준 */
export function printedSize(placement: Placement, spot: Spot): Size {
	const scale = scaleOf(placement, spot);
	return {
		height: spot.image.height * scale,
		width: spot.image.width * scale,
	};
}

export interface PlacedBox extends Size {
	centerX: number;
	centerY: number;
}

/** 칸을 1로 본 위치와 크기. 크기는 돌리기 전 기준이라 CSS에서 가운데를 축으로 돌려 그린다 */
export function placedBox(placement: Placement, spot: Spot): PlacedBox {
	const { frame } = spot;
	const printed = printedSize(placement, spot);
	return {
		centerX: 0.5 + placement.offsetX / frame.width,
		centerY: 0.5 + placement.offsetY / frame.height,
		height: printed.height / frame.height,
		width: printed.width / frame.width,
	};
}

function turned({ x, y }: Point, rotation: number): Point {
	const radians = (rotation * Math.PI) / 180;
	const cos = Math.cos(radians);
	const sin = Math.sin(radians);
	return { x: x * cos - y * sin, y: x * sin + y * cos };
}

/** 이미지 방향에서 본 가운데의 위치 */
function alongImage({ offsetX, offsetY, rotation }: Placement): Point {
	return turned({ x: offsetX, y: offsetY }, -rotation);
}

/** 칸에 빈틈을 만들지 않고(작은 이미지는 칸을 벗어나지 않고) 움직일 수 있는 거리. 이미지 방향 기준 */
function reachOf(placement: Placement, spot: Spot): Point {
	const needed = boundsOf(spot.frame, placement.rotation);
	const printed = printedSize(placement, spot);
	return {
		x: Math.abs(printed.width - needed.width) / 2,
		y: Math.abs(printed.height - needed.height) / 2,
	};
}

function clamp(value: number, limit: number): number {
	return Math.min(limit, Math.max(-limit, value));
}

function confined(placement: Placement, reach: Point): Placement {
	const point = alongImage(placement);
	const { x, y } = turned(
		{ x: clamp(point.x, reach.x), y: clamp(point.y, reach.y) },
		placement.rotation,
	);
	return { ...placement, offsetX: x, offsetY: y };
}

/** 방향키처럼 정확한 이동(mm). 일부러 빈틈을 둘 수 있게 막지 않는다 */
export function movedBy(placement: Placement, move: Point): Placement {
	return {
		...placement,
		offsetX: placement.offsetX + move.x,
		offsetY: placement.offsetY + move.y,
	};
}

/** 끌어서 옮기기(mm). 칸에 빈틈이 생기지 않는 데서 멈춘다. 이미 그 밖에 있었다면 더 나가지만 않는다 */
export function dragged(
	placement: Placement,
	move: Point,
	spot: Spot,
): Placement {
	const start = alongImage(placement);
	const reach = reachOf(placement, spot);
	return confined(movedBy(placement, move), {
		x: Math.max(reach.x, Math.abs(start.x)),
		y: Math.max(reach.y, Math.abs(start.y)),
	});
}

/**
 * 크기·각도·칸이 바뀐 배치. 위치(mm)는 지키되, 빈틈이 없던 배치라면 바뀐 뒤에도 빈틈이 없게 당긴다.
 */
export function refitted(
	before: { placement: Placement; spot: Spot },
	after: { placement: Placement; spot: Spot },
): Placement {
	const point = alongImage(before.placement);
	const reach = reachOf(before.placement, before.spot);
	const inside =
		Math.abs(point.x) <= reach.x + TOLERANCE &&
		Math.abs(point.y) <= reach.y + TOLERANCE;
	return inside
		? confined(after.placement, reachOf(after.placement, after.spot))
		: after.placement;
}

export function adjusted(
	placement: Placement,
	patch: Partial<Pick<Placement, "fit" | "rotation" | "zoom">>,
	spot: Spot,
): Placement {
	return refitted(
		{ placement, spot },
		{ placement: { ...placement, ...patch }, spot },
	);
}

/** 0 이상 360 미만의 각도 */
export function normalizedAngle(degrees: number): number {
	return ((degrees % FULL_TURN) + FULL_TURN) % FULL_TURN;
}

/** 칸 밖으로 잘리는 비율 (양쪽 합, 0~1). 기울였으면 감싸는 상자 기준 */
export function cropOf(
	placement: Placement,
	spot: Spot,
): { horizontal: number; vertical: number } {
	const bounds = boundsOf(printedSize(placement, spot), placement.rotation);
	return {
		horizontal: cropped(bounds.width, spot.frame.width, placement.offsetX),
		vertical: cropped(bounds.height, spot.frame.height, placement.offsetY),
	};
}

function cropped(size: number, space: number, offset: number): number {
	const before = Math.max(0, size / 2 - offset - space / 2);
	const after = Math.max(0, size / 2 + offset - space / 2);
	return Math.min(1, (before + after) / size);
}

/** 종이에 찍힐 때의 해상도 */
export function dpiOf(placement: Placement, spot: Spot): number {
	return MM_PER_INCH / scaleOf(placement, spot);
}
