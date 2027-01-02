import { flipEdge, isDuplex } from "@jwc/print-editor/printing";
import { Callout } from "@jwc/ui-patterns/components/callout";

import { usePrintDocument } from "./print-context";

const FLIP_EDGES = { long: "긴 쪽", short: "짧은 쪽" } as const;

/** 양면은 웹페이지가 켤 수 없고 인쇄 창에서 골라야 한다 */
export function DuplexGuide() {
	const duplex = usePrintDocument(isDuplex);
	const edge = usePrintDocument(flipEdge);
	return duplex ? (
		<Callout role="note" title="인쇄 창에서 양면 인쇄를 켜주세요">
			넘기는 방향은 &ldquo;{FLIP_EDGES[edge]}으로 넘기기&rdquo;를 고릅니다.
		</Callout>
	) : null;
}
