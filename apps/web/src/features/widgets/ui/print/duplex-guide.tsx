import { isDuplex } from "@jwc/print-editor/printing";
import { Callout } from "@jwc/ui-patterns/components/callout";

import { usePrintDocument } from "./print-context";

/** 뒷면이 거꾸로 나오지 않게 종이를 넘기는 쪽 */
const FLIP_EDGES = { landscape: "짧은 쪽", portrait: "긴 쪽" } as const;

/** 양면은 웹페이지가 켤 수 없고 인쇄 창에서 골라야 한다 */
export function DuplexGuide() {
	const duplex = usePrintDocument(isDuplex);
	const orientation = usePrintDocument((doc) => doc.paper.orientation);
	return duplex ? (
		<Callout role="note" title="인쇄 창에서 양면 인쇄를 켜주세요">
			넘기는 방향은 &ldquo;{FLIP_EDGES[orientation]}으로 넘기기&rdquo;를
			고릅니다. 양면이 안 되는 프린터는 홀수 쪽을 먼저 인쇄하고, 종이를 뒤집어
			넣은 뒤 짝수 쪽을 인쇄합니다.
		</Callout>
	) : null;
}
