import { LIMITS } from "@jwc/print-editor/document";
import type { Paper } from "@jwc/print-editor/document";
import { turnPaper } from "@jwc/print-editor/edits";
import { paperSize } from "@jwc/print-editor/paper";
import { Disclosure } from "@jwc/ui-patterns/components/form-controls";
import { LabeledSwitch } from "@jwc/ui-patterns/components/pickers";

import { Choice } from "./choice";
import { EditorPanel } from "./editor-panel";
import { usePrintDocument, usePrintSession } from "./print-context";
import { useChangePaper } from "./use-change-paper";
import { ValueField } from "./value-field";

const SIZES = [
	{ label: "A3", value: "A3" },
	{ label: "A4", value: "A4" },
	{ label: "A5", value: "A5" },
	{ label: "레터", value: "Letter" },
] as const;
const ORIENTATIONS = [
	{ label: "가로", value: "landscape" },
	{ label: "세로", value: "portrait" },
] as const;
const SIDES = [
	{ label: "단면", value: "single" },
	{ label: "양면", value: "duplex" },
] as const;
const MARGIN_SIDES = [
	{ key: "top", label: "위 여백" },
	{ key: "bottom", label: "아래 여백" },
	{ key: "left", label: "왼쪽 여백" },
	{ key: "right", label: "오른쪽 여백" },
] as const;

/** 인쇄할 종이와 그 가장자리 */
export function PaperPanel() {
	const change = useChangePaper();
	const paper = usePrintDocument((doc) => doc.paper);
	const booklet = usePrintDocument((doc) => doc.arrange === "booklet");
	const { height, width } = paperSize(paper);
	return (
		<EditorPanel
			description={`${width} × ${height}mm`}
			name="paper"
			title="용지"
		>
			<Choice
				choices={SIZES}
				hint="프린터에 넣은 종이와 같은 크기를 고릅니다."
				label="용지 크기"
				onChange={(size) => change({ size })}
				value={paper.size}
			/>
			{booklet ? null : <SheetOptions orientation={paper.orientation} />}
			<MarginValues margin={paper.margin} />
			<GuideSwitch booklet={booklet} />
		</EditorPanel>
	);
}

/** 소책자에서는 가로·양면으로 정해져 고를 것이 없다 */
function SheetOptions({ orientation }: { orientation: Paper["orientation"] }) {
	const session = usePrintSession();
	const sides = usePrintDocument((doc) => (doc.duplex ? "duplex" : "single"));
	return (
		<>
			<Choice
				choices={ORIENTATIONS}
				label="용지 방향"
				onChange={(next) => session.edit((doc) => turnPaper(doc, next))}
				value={orientation}
			/>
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
		</>
	);
}

function MarginValues({ margin }: { margin: Paper["margin"] }) {
	const change = useChangePaper();
	const even = MARGIN_SIDES.every(({ key }) => margin[key] === margin.top);
	return (
		<div className="space-y-2">
			<ValueField
				{...LIMITS.margin}
				label="네 변 여백"
				onChange={(value, stepping) => {
					const all = { bottom: value, left: value, right: value, top: value };
					change({ margin: all }, stepping ? "margin" : null);
				}}
				step={1}
				unit="mm"
				value={even ? margin.top : null}
			/>
			<p className="text-muted-foreground type-caption1 text-pretty">
				프린터가 가장자리를 못 찍으면 3~5mm로 늘립니다.
			</p>
			<Disclosure
				contentClassName="grid grid-cols-2 gap-3 pt-2"
				label="변마다 다르게"
			>
				{MARGIN_SIDES.map(({ key, label }) => (
					<ValueField
						{...LIMITS.margin}
						key={key}
						label={label}
						onChange={(value, stepping) =>
							change(
								{ margin: { ...margin, [key]: value } },
								stepping ? key : null,
							)
						}
						step={1}
						unit="mm"
						value={margin[key]}
					/>
				))}
			</Disclosure>
		</div>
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
