import { LIMITS, SAFE_MARGIN } from "@jwc/print-editor/document";
import type { Paper } from "@jwc/print-editor/document";
import { slotCount } from "@jwc/print-editor/paper";
import { initialPaper, resetMargins } from "@jwc/print-editor/reset";
import { Disclosure } from "@jwc/ui-patterns/components/form-controls";

import { EditorPanel } from "./editor-panel";
import { usePrintDocument } from "./print-context";
import { useChangePaper } from "./use-change-paper";
import { ValueField, ValueGrid } from "./value-field";

const SIDE_MARGINS = {
	bottom: { label: "아래 여백", sides: ["bottom"] },
	left: { label: "왼쪽 여백", sides: ["left"] },
	right: { label: "오른쪽 여백", sides: ["right"] },
	top: { label: "위 여백", sides: ["top"] },
} as const;
/** 변마다 정하는 여백. 소책자는 접는 선을 마주 보는 두 변이 늘 같다 */
const MARGIN_FIELDS = {
	free: [
		SIDE_MARGINS.top,
		SIDE_MARGINS.bottom,
		SIDE_MARGINS.left,
		SIDE_MARGINS.right,
	],
	landscape: [
		SIDE_MARGINS.top,
		SIDE_MARGINS.bottom,
		{ label: "왼쪽·오른쪽 여백", sides: ["left", "right"] },
	],
	portrait: [
		{ label: "위·아래 여백", sides: ["top", "bottom"] },
		SIDE_MARGINS.left,
		SIDE_MARGINS.right,
	],
} as const;

/** 종이 가장자리와 이미지 사이의 빈 자리 */
export function MarginPanel() {
	const paper = usePrintDocument((doc) => doc.paper);
	const booklet = usePrintDocument((doc) => doc.arrange === "booklet");
	return (
		<EditorPanel reset={resetMargins} title="여백">
			<div className="space-y-2">
				<ValueGrid>
					<EvenMargin margin={paper.margin} />
					<GapValues paper={paper} />
				</ValueGrid>
				<p className="text-muted-foreground type-caption1 text-pretty">
					{booklet ? "가운데 여백은 접는 선 양쪽에 반씩 들어갑니다. " : ""}
					네 변은 프린터가 못 찍는 가장자리라 {SAFE_MARGIN}mm 이상을 권합니다.
					그래도 잘리면 더 늘립니다. 이미지가 칸보다 좁으면 남는 자리도 여백처럼
					보입니다.
				</p>
				<SideMargins booklet={booklet} paper={paper} />
			</div>
		</EditorPanel>
	);
}

function EvenMargin({ margin }: Pick<Paper, "margin">) {
	const change = useChangePaper();
	const even = Object.values(margin).every((value) => value === margin.top);
	return (
		<ValueField
			{...LIMITS.margin}
			initial={SAFE_MARGIN}
			label="네 변 여백"
			onChange={(value, stepping) => {
				const all = { bottom: value, left: value, right: value, top: value };
				change({ margin: all }, stepping ? "margin" : null);
			}}
			step={1}
			unit="mm"
			value={even ? margin.top : null}
		/>
	);
}

/** 이미지 사이가 있는 방향만 보인다. 둘뿐이면 그 사이가 종이의 가운데다 */
function GapValues({ paper }: { paper: Paper }) {
	const change = useChangePaper();
	const initial = initialPaper(paper.orientation);
	const pair = slotCount(paper) === 2;
	const gaps = [
		{
			key: "gapX",
			label: pair ? "가운데 여백" : "좌우 간격",
			used: paper.columns > 1,
		},
		{
			key: "gapY",
			label: pair ? "가운데 여백" : "위아래 간격",
			used: paper.rows > 1,
		},
	] as const;
	return gaps
		.filter(({ used }) => used)
		.map(({ key, label }) => (
			<ValueField
				{...LIMITS.gap}
				initial={initial[key]}
				key={key}
				label={label}
				onChange={(value, stepping) =>
					change({ [key]: value }, stepping ? key : null)
				}
				step={1}
				unit="mm"
				value={paper[key]}
			/>
		));
}

function SideMargins({ booklet, paper }: { booklet: boolean; paper: Paper }) {
	const change = useChangePaper();
	const { margin } = paper;
	return (
		<Disclosure contentClassName="pt-2" label="변마다 다르게">
			<ValueGrid>
				{MARGIN_FIELDS[booklet ? paper.orientation : "free"].map(
					({ label, sides }) => (
						<ValueField
							{...LIMITS.margin}
							initial={SAFE_MARGIN}
							key={label}
							label={label}
							onChange={(value, stepping) => {
								const next = { ...margin };
								for (const side of sides) {
									next[side] = value;
								}
								change({ margin: next }, stepping ? label : null);
							}}
							step={1}
							unit="mm"
							value={margin[sides[0]]}
						/>
					),
				)}
			</ValueGrid>
		</Disclosure>
	);
}
