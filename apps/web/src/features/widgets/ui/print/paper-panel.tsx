import type { Paper } from "@jwc/print-editor/document";
import { turnPaper } from "@jwc/print-editor/edits";
import { paperSize } from "@jwc/print-editor/paper";
import { resetPaper } from "@jwc/print-editor/reset";
import { LabeledSwitch } from "@jwc/ui-patterns/components/pickers";

import { Choice } from "./choice";
import { ORIENTATIONS } from "./choices";
import { EditorPanel } from "./editor-panel";
import { usePrintDocument, usePrintSession } from "./print-context";
import { QualityChoice } from "./quality-choice";
import { useChangePaper } from "./use-change-paper";

const SIZES = [
	{ label: "A3", value: "A3" },
	{ label: "A4", value: "A4" },
	{ label: "A5", value: "A5" },
	{ label: "레터", value: "Letter" },
] as const;
const BOOKLET_HINTS = {
	landscape: "책처럼 옆으로 넘깁니다. 세로로 긴 이미지에 맞습니다.",
	portrait: "달력처럼 위로 넘깁니다. 가로로 긴 이미지에 맞습니다.",
} as const;
const SIDES = [
	{ label: "단면", value: "single" },
	{ label: "양면", value: "duplex" },
] as const;

/** 인쇄할 종이 */
export function PaperPanel() {
	const change = useChangePaper();
	const paper = usePrintDocument((doc) => doc.paper);
	const booklet = usePrintDocument((doc) => doc.arrange === "booklet");
	const { height, width } = paperSize(paper);
	return (
		<EditorPanel
			description={`${width} × ${height}mm`}
			reset={resetPaper}
			title="용지"
		>
			<Choice
				choices={SIZES}
				hint="프린터에 넣은 종이와 같은 크기를 고릅니다."
				label="용지 크기"
				onChange={(size) => change({ size })}
				value={paper.size}
			/>
			<OrientationChoice booklet={booklet} orientation={paper.orientation} />
			{booklet ? null : <SidesChoice />}
			<QualityChoice />
			<GuideSwitch booklet={booklet} />
		</EditorPanel>
	);
}

function OrientationChoice({
	booklet,
	orientation,
}: {
	booklet: boolean;
	orientation: Paper["orientation"];
}) {
	const session = usePrintSession();
	return (
		<Choice
			choices={ORIENTATIONS}
			hint={booklet ? BOOKLET_HINTS[orientation] : undefined}
			label="용지 방향"
			onChange={(next) => session.edit((doc) => turnPaper(doc, next))}
			value={orientation}
		/>
	);
}

/** 소책자는 늘 양면이라 고를 것이 없다 */
function SidesChoice() {
	const session = usePrintSession();
	const sides = usePrintDocument((doc) => (doc.duplex ? "duplex" : "single"));
	return (
		<Choice
			choices={SIDES}
			hint={
				sides === "duplex"
					? "이어지는 두 면을 종이 한 장의 앞뒤에 인쇄합니다."
					: undefined
			}
			label="인쇄 면"
			onChange={(next) =>
				session.edit((doc) => ({ ...doc, duplex: next === "duplex" }))
			}
			value={sides}
		/>
	);
}

function GuideSwitch({ booklet }: { booklet: boolean }) {
	const session = usePrintSession();
	const guides = usePrintDocument((doc) => doc.guides);
	return (
		<div className="space-y-1.5">
			<LabeledSwitch
				checked={guides}
				label={booklet ? "접는 선 인쇄" : "자르는 선 인쇄"}
				onChange={(next) => session.edit((doc) => ({ ...doc, guides: next }))}
			/>
			<p className="text-muted-foreground type-caption1 text-pretty">
				{booklet
					? "종이 한가운데에 점선을 함께 인쇄합니다."
					: "칸의 가장자리를 따라 점선을 함께 인쇄합니다."}
			</p>
		</div>
	);
}
