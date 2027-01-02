import { imageOf, placementAt } from "@jwc/print-editor/document";
import type {
	Placement,
	PrintDocument,
	SlotRef,
} from "@jwc/print-editor/document";
import type { Spot } from "@jwc/print-editor/geometry";
import { slotSize } from "@jwc/print-editor/paper";
import { useSelector } from "@tanstack/react-store";
import { createContext, use } from "react";

import type { PrintSession } from "./print-session";
import type { PrintState } from "./print-state";

/** 값은 편집기가 떠 있는 동안 바뀌지 않는다. 상태는 usePrintState로 필요한 것만 구독한다 */
export const PrintSessionContext = createContext<PrintSession | null>(null);

export function usePrintSession(): PrintSession {
	const session = use(PrintSessionContext);
	if (session === null) {
		throw new Error("usePrintSession must be used inside <PrintEditor>");
	}
	return session;
}

export function usePrintState<T>(select: (state: PrintState) => T): T {
	return useSelector(usePrintSession().store, select);
}

/** 문서에서 고른 조각이 바뀔 때만 다시 그린다 */
export function usePrintDocument<T>(select: (document: PrintDocument) => T): T {
	return usePrintState((state) => select(state.history.present));
}

/** print는 고른 화질에 모자란 것을 쓰지 않는다. screen은 새로 만드는 동안 깜빡이지 않게 전의 것을 보인다 */
export type ImageUse = "print" | "screen";

/** 이미지 주소. 줄인 것이 준비되기 전이나 줄일 수 없으면 올린 원본이다 */
export function useImageUrl(id: string, purpose: ImageUse): string | undefined {
	const session = usePrintSession();
	const made = usePrintState(({ renditions }) => {
		const image = renditions.get(id);
		return image?.enough || purpose === "screen" ? image?.url : undefined;
	});
	return made ?? session.urlOf(id);
}

export interface SelectedSlot {
	at: SlotRef;
	imageId: string;
	name: string;
	placement: Placement;
	spot: Spot;
}

/** 고른 칸에 이미지가 있을 때만 */
export function useSelectedSlot(): SelectedSlot | null {
	const at = usePrintState((state) => state.selection);
	const placement = usePrintDocument((doc) => placementAt(doc, at));
	const image = usePrintDocument((doc) => imageOf(doc.images, placement));
	const paper = usePrintDocument((doc) => doc.paper);
	return at && image && placement
		? {
				at,
				imageId: image.id,
				name: image.name,
				placement,
				spot: { frame: slotSize(paper), image },
			}
		: null;
}
