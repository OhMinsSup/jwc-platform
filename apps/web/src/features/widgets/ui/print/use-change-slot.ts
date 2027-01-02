import type { Placement } from "@jwc/print-editor/document";
import { changePlacement } from "@jwc/print-editor/edits";
import type { Spot } from "@jwc/print-editor/geometry";

import { usePrintSession } from "./print-context";
import type { SelectedSlot } from "./print-context";

/** 고른 칸의 배치를 바꾼다. mergeKey가 이어지면 한 번에 되돌린다 */
export function useChangeSlot({ at }: SelectedSlot) {
	const session = usePrintSession();
	return (
		next: (placement: Placement, spot: Spot) => Placement,
		mergeKey: string | null = null,
	) => session.edit((doc) => changePlacement(doc, at, next), mergeKey);
}
