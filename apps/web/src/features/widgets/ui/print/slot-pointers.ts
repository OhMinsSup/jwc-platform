import type { Pinch } from "@jwc/print-editor/geometry";

/** 칸에 닿은 손가락(또는 마우스) 하나의 자리 (px) */
export interface Contact {
	id: number;
	x: number;
	y: number;
}

/** 손가락을 대기 시작한 순간의 칸 */
export interface SlotBox {
	/** 칸 가운데의 화면 자리 (px) */
	center: { x: number; y: number };
	mmPerPx: number;
}

function middle(contacts: readonly Contact[]) {
	const [first, last] = [contacts[0], contacts.at(-1)];
	return {
		x: ((first?.x ?? 0) + (last?.x ?? 0)) / 2,
		y: ((first?.y ?? 0) + (last?.y ?? 0)) / 2,
	};
}

function spread(contacts: readonly Contact[]): number {
	const [first, second] = contacts;
	return first && second
		? Math.hypot(first.x - second.x, first.y - second.y)
		: 0;
}

/** 누르다가 흔들린 것으로 보는 거리 (px) */
const SLOP = 3;

/** 손가락이 하나라도 흔들림보다 멀리 갔는지 */
export function hasMoved(
	from: readonly Contact[],
	to: readonly Contact[],
): boolean {
	return to.some(({ x, y }, index) => {
		const start = from[index];
		return start && Math.hypot(x - start.x, y - start.y) >= SLOP;
	});
}

/** 두 시점의 손가락 자리를 옮긴 거리와 벌린 배율로 바꾼다 */
export function pinchOf(
	from: readonly Contact[],
	to: readonly Contact[],
	{ center, mmPerPx }: SlotBox,
): Pinch {
	const start = middle(from);
	const now = middle(to);
	const before = spread(from);
	return {
		focus: {
			x: (start.x - center.x) * mmPerPx,
			y: (start.y - center.y) * mmPerPx,
		},
		move: { x: (now.x - start.x) * mmPerPx, y: (now.y - start.y) * mmPerPx },
		scale: before > 0 ? spread(to) / before : 1,
	};
}
