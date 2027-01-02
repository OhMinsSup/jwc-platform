import { LIMITS, placementAt, slotKey } from "@jwc/print-editor/document";
import type { Placement, SlotRef } from "@jwc/print-editor/document";
import { changePlacement, clearSlot } from "@jwc/print-editor/edits";
import { adjusted, dragged, movedBy } from "@jwc/print-editor/geometry";
import type { Size } from "@jwc/print-editor/paper";
import { useEffect, useEffectEvent, useRef } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

import { usePrintSession } from "./print-context";
import type { PrintSession } from "./print-session";
import { stepScale } from "./step-scale";

interface SlotTarget {
	at: SlotRef;
	frame: Size;
	selected: boolean;
}

interface Drag {
	mergeKey: string;
	mmPerPx: number;
	placement: Placement;
	x: number;
	y: number;
}

const WHEEL_ZOOM = 0.01;

const ARROWS: Partial<Record<string, { x: number; y: number }>> = {
	ArrowDown: { x: 0, y: 1 },
	ArrowLeft: { x: -1, y: 0 },
	ArrowRight: { x: 1, y: 0 },
	ArrowUp: { x: 0, y: -1 },
};
/** Shift를 함께 누르면 글자가 + _ 로 바뀐다 */
const ZOOM_KEYS: Partial<Record<string, number>> = {
	"+": 0.1,
	"-": -0.01,
	"=": 0.01,
	_: -0.1,
};
const CLEAR_KEYS = new Set(["Backspace", "Delete"]);

/** 같은 칸에서 이어지는 확대는 막대·휠·키보드 어느 것이든 한 번에 되돌린다 */
export function zoomKey(at: SlotRef): string {
	return `zoom:${slotKey(at)}`;
}

function zoomBy(session: PrintSession, at: SlotRef, amount: number): void {
	const { max, min } = LIMITS.zoom;
	session.edit(
		(doc) =>
			changePlacement(doc, at, (current, spot) => {
				const zoom = Math.min(max, Math.max(min, current.zoom + amount));
				return adjusted(current, { zoom }, spot);
			}),
		zoomKey(at),
	);
}

/** 입력하던 숫자를 먼저 적용한다. 칸을 고르면 입력창이 다른 칸의 것으로 바뀌기 때문이다 */
function commitTyping(): void {
	if (document.activeElement instanceof HTMLInputElement) {
		document.activeElement.blur();
	}
}

/**
 * 트랙패드 두 손가락 벌리기와 Ctrl+휠은 브라우저가 페이지를 확대하므로 막아야 한다.
 * React의 onWheel은 passive라 막을 수 없어 직접 듣는다.
 */
function useWheelZoom({ at, selected }: SlotTarget) {
	const session = usePrintSession();
	const ref = useRef<HTMLButtonElement>(null);
	const onWheel = useEffectEvent((event: WheelEvent) => {
		if (selected && (event.ctrlKey || event.metaKey)) {
			event.preventDefault();
			zoomBy(session, at, -event.deltaY * WHEEL_ZOOM);
		}
	});
	useEffect(() => {
		const element = ref.current;
		const controller = new AbortController();
		element?.addEventListener("wheel", onWheel, {
			passive: false,
			signal: controller.signal,
		});
		return () => controller.abort();
	}, []);
	return ref;
}

function useDragMove({ at, frame, selected }: SlotTarget) {
	const session = usePrintSession();
	const drag = useRef<Drag | null>(null);
	const endDrag = () => {
		drag.current = null;
	};
	return {
		onPointerCancel: endDrag,
		onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
			// 손가락은 고르지 않은 칸 위에서 화면을 넘길 수 있어야 한다. 누르기는 onClick이 고른다
			const scrolls = event.pointerType === "touch" && !selected;
			if (event.button !== 0 || scrolls) {
				return;
			}
			commitTyping();
			session.select(at);
			const placement = placementAt(session.store.get().history.present, at);
			if (placement) {
				const { width } = event.currentTarget.getBoundingClientRect();
				event.currentTarget.setPointerCapture(event.pointerId);
				drag.current = {
					mergeKey: `drag:${event.pointerId}:${event.timeStamp}`,
					mmPerPx: frame.width / width,
					placement,
					x: event.clientX,
					y: event.clientY,
				};
			}
		},
		onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
			const start = drag.current;
			if (!start) {
				return;
			}
			const move = {
				x: (event.clientX - start.x) * start.mmPerPx,
				y: (event.clientY - start.y) * start.mmPerPx,
			};
			session.edit(
				(doc) =>
					changePlacement(doc, at, (_, spot) =>
						dragged(start.placement, move, spot),
					),
				start.mergeKey,
			);
		},
		onPointerUp: endDrag,
	};
}

function useEditKeys({ at, selected }: SlotTarget) {
	const session = usePrintSession();
	/** 1mm에 step을 곱한 만큼 옮긴다 */
	const nudge = (arrow: { x: number; y: number }, step: number) => {
		const move = { x: arrow.x * step, y: arrow.y * step };
		session.edit(
			(doc) => changePlacement(doc, at, (current) => movedBy(current, move)),
			`nudge:${slotKey(at)}`,
		);
	};
	/** 이 칸이 처리한 키면 true */
	const pressed = (key: string, step: number): boolean => {
		const arrow = ARROWS[key];
		const zoom = ZOOM_KEYS[key];
		if (arrow) {
			nudge(arrow, step);
		} else if (zoom !== undefined) {
			zoomBy(session, at, zoom);
		} else if (CLEAR_KEYS.has(key)) {
			session.edit((doc) => clearSlot(doc, at));
		} else if (key === "Escape") {
			session.select(null);
		} else {
			return false;
		}
		return true;
	};
	return (event: KeyboardEvent<HTMLButtonElement>) => {
		const shortcut = event.metaKey || event.ctrlKey;
		if (selected && !shortcut && pressed(event.key, stepScale(event))) {
			event.preventDefault();
		}
	};
}

/** 칸 하나의 고르기·끌기·확대·키보드 편집 */
export function useSlotGestures(target: SlotTarget) {
	const session = usePrintSession();
	const ref = useWheelZoom(target);
	const drag = useDragMove(target);
	const onKeyDown = useEditKeys(target);
	return { ...drag, onClick: () => session.select(target.at), onKeyDown, ref };
}
