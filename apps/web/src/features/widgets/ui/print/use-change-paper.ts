import type { Paper } from "@jwc/print-editor/document";
import { changePaper } from "@jwc/print-editor/edits";

import { usePrintSession } from "./print-context";

/** 용지 값을 바꾼다. stepKey가 이어지는 변경은 한 번에 되돌린다 */
export function useChangePaper() {
	const session = usePrintSession();
	return (patch: Partial<Paper>, stepKey: string | null = null) =>
		session.edit(
			(doc) => changePaper(doc, patch),
			stepKey === null ? null : `paper:${stepKey}`,
		);
}
