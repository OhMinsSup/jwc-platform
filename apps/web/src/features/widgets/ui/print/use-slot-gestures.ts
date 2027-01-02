import { placementAt, slotKey } from "@jwc/print-editor/document";
import type { Placement, SlotRef } from "@jwc/print-editor/document";
import { changePlacement, clearSlot } from "@jwc/print-editor/edits";
import { movedBy, pinched, zoomed } from "@jwc/print-editor/geometry";
import type { Size } from "@jwc/print-editor/paper";
import { useEffect, useEffectEvent, useRef } from "react";
import type { KeyboardEvent, PointerEvent } from "react";

import { usePrintSession } from "./print-context";
import type { PrintSession } from "./print-session";
import { hasMoved, pinchOf } from "./slot-pointers";
import type { Contact, SlotBox } from "./slot-pointers";
import { stepScale } from "./step-scale";

interface SlotTarget {
	at: SlotRef;
	frame: Size;
	selected: boolean;
}

/** 손가락을 댄 순간의 모습. 움직임은 늘 여기서부터 잰다 */
interface Grip {
	box: SlotBox;
	contacts: readonly Contact[];
	mergeKey: string;
	/** 흔들림보다 멀리 움직여 옮기기로 본다 */
	moving: boolean;
	placement: Placement;
}

const MAX_CONTACTS = 2;
const WHEEL_ZOOM = 0.01;
/** 톱니가 있는 마우스 휠은 한 칸에 100px 넘게 보낸다. 한 번에 바꾸는 배율을 여기서 끊는다 */
const MAX_WHEEL_STEP = 0.1;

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
	session.edit(
		(doc) =>
			changePlacement(doc, at, (current, spot) =>
				zoomed(current, current.zoom + amount, spot),
			),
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
			const step = Math.min(
				MAX_WHEEL_STEP,
				Math.abs(event.deltaY) * WHEEL_ZOOM,
			);
			zoomBy(session, at, -Math.sign(event.deltaY) * step);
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

function contactOf({
	clientX,
	clientY,
	pointerId,
}: PointerEvent<HTMLButtonElement>): Contact {
	return { id: pointerId, x: clientX, y: clientY };
}

/** 칸에 닿은 손가락을 세고, 움직임을 댄 순간과 견준다 */
function useGrip({ at, frame }: SlotTarget) {
	const session = usePrintSession();
	const contacts = useRef<readonly Contact[]>([]);
	const grip = useRef<Grip | null>(null);

	/** 손가락 수가 바뀔 때마다 지금 모습을 새 기준으로 삼는다 */
	const hold = (button: HTMLButtonElement, next: readonly Contact[]) => {
		const placement = placementAt(session.store.get().history.present, at);
		const { height, left, top, width } = button.getBoundingClientRect();
		const mergeKey = grip.current?.mergeKey ?? `drag:${performance.now()}`;
		const center = { x: left + width / 2, y: top + height / 2 };
		contacts.current = next;
		grip.current =
			placement && next.length > 0
				? {
						box: { center, mmPerPx: frame.width / width },
						contacts: next,
						mergeKey,
						moving: grip.current?.moving ?? false,
						placement,
					}
				: null;
	};
	/** 쥔 손가락의 새 자리를 적고 지금까지의 움직임을 잰다. 쥐지 않았거나 흔들린 것뿐이면 null */
	const track = (moved: Contact) => {
		const start = grip.current;
		if (!start?.contacts.some(({ id }) => id === moved.id)) {
			return null;
		}
		contacts.current = contacts.current.map((contact) =>
			contact.id === moved.id ? moved : contact,
		);
		start.moving ||= hasMoved(start.contacts, contacts.current);
		if (!start.moving) {
			return null;
		}
		return {
			...start,
			pinch: pinchOf(start.contacts, contacts.current, start.box),
		};
	};
	return { contacts, hold, track };
}

/** 한 손가락·마우스는 옮기고, 두 손가락은 함께 키우거나 줄인다 */
function useDragMove(target: SlotTarget) {
	const { at, selected } = target;
	const session = usePrintSession();
	const { contacts, hold, track } = useGrip(target);
	const release = (event: PointerEvent<HTMLButtonElement>) =>
		hold(
			event.currentTarget,
			contacts.current.filter(({ id }) => id !== event.pointerId),
		);
	return {
		onPointerCancel: release,
		onPointerDown: (event: PointerEvent<HTMLButtonElement>) => {
			// 손가락은 고르지 않은 칸 위에서 화면을 넘길 수 있어야 한다. 누르기는 onClick이 고른다
			const scrolls = event.pointerType === "touch" && !selected;
			const full = contacts.current.length >= MAX_CONTACTS;
			if (event.button !== 0 || scrolls || full) {
				return;
			}
			commitTyping();
			session.select(at);
			event.currentTarget.setPointerCapture(event.pointerId);
			hold(event.currentTarget, [...contacts.current, contactOf(event)]);
		},
		onPointerMove: (event: PointerEvent<HTMLButtonElement>) => {
			const held = track(contactOf(event));
			if (held) {
				session.edit(
					(doc) =>
						changePlacement(doc, at, (_, spot) =>
							pinched(held.placement, held.pinch, spot),
						),
					held.mergeKey,
				);
			}
		},
		onPointerUp: release,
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
	const onClick = () => {
		session.select(target.at);
		const placement = placementAt(
			session.store.get().history.present,
			target.at,
		);
		session.showPanel(placement ? "edit" : "images");
		// 패널이 열려 용지 자리가 줄어든 다음에, 고른 칸이 가려졌을 때만 넘긴다
		if (!target.selected) {
			requestAnimationFrame(() =>
				ref.current?.scrollIntoView({ block: "nearest" }),
			);
		}
	};
	return { ...drag, onClick, onKeyDown, ref };
}
