import { LIMITS } from "@jwc/print-editor/document";
import type { Paper } from "@jwc/print-editor/document";
import { commonFit, fitAll } from "@jwc/print-editor/edit-all";
import { arrangeAll } from "@jwc/print-editor/edits";
import { gridChoices } from "@jwc/print-editor/grid";
import { MIN_SLOT, slotSize } from "@jwc/print-editor/paper";
import { Disclosure } from "@jwc/ui-patterns/components/form-controls";

import { ArrangeChoice } from "./arrange-choice";
import { Choice } from "./choice";
import { FITS } from "./choices";
import { EditorPanel } from "./editor-panel";
import { usePrintDocument, usePrintSession } from "./print-context";
import { useChangePaper } from "./use-change-paper";
import { ValueField, ValueGrid } from "./value-field";

const FIT_HINTS = {
	cover: "칸에 빈틈이 없습니다. 비율이 다르면 가장자리가 잘립니다.",
	contain: "이미지가 잘리지 않습니다. 비율이 다르면 흰 여백이 남습니다.",
	mixed: "이미지마다 다릅니다. 고르면 모두 같게 바꿉니다.",
} as const;

/** 한 면에 무엇을 몇 개, 어떤 간격으로 놓을지 */
export function LayoutPanel() {
	const paper = usePrintDocument((doc) => doc.paper);
	const booklet = usePrintDocument((doc) => doc.arrange === "booklet");
	const { height, width } = slotSize(paper);
	return (
		<EditorPanel
			description={`한 칸 ${width.toFixed(1)} × ${height.toFixed(1)}mm`}
			name="layout"
			title="배치"
		>
			<ArrangeAll />
			{booklet ? null : <GridChoice paper={paper} />}
			<FitChoice />
			<GapValues booklet={booklet} paper={paper} />
			{booklet ? null : <CustomGrid paper={paper} />}
		</EditorPanel>
	);
}

function ArrangeAll() {
	const session = usePrintSession();
	const arrange = usePrintDocument((doc) => doc.arrange);
	return (
		<ArrangeChoice
			note="바꾸면 이미지를 처음부터 다시 놓습니다."
			onChange={(next) => session.edit((doc) => arrangeAll(doc, next))}
			value={arrange}
		/>
	);
}

function GridChoice({ paper }: { paper: Paper }) {
	const change = useChangePaper();
	const grids = gridChoices(paper.orientation).map((grid) => ({
		...grid,
		label: String(grid.columns * grid.rows),
		value: `${grid.columns}x${grid.rows}`,
	}));
	const current = `${paper.columns}x${paper.rows}`;
	return (
		<Choice
			choices={grids}
			label="한 면에 놓는 개수"
			onChange={(next) => {
				const grid = grids.find(({ value }) => value === next);
				if (grid) {
					change({ columns: grid.columns, rows: grid.rows });
				}
			}}
			value={grids.some(({ value }) => value === current) ? current : null}
		/>
	);
}

function FitChoice() {
	const session = usePrintSession();
	const fit = usePrintDocument(commonFit);
	return (
		<Choice
			choices={FITS}
			hint={FIT_HINTS[fit ?? "mixed"]}
			label="모든 이미지 맞춤"
			onChange={(next) => session.edit((doc) => fitAll(doc, next))}
			value={fit}
		/>
	);
}

/** 사이가 있는 방향의 간격만 보인다. 소책자는 접는 자리의 두 쪽 사이다 */
function GapValues({ booklet, paper }: { booklet: boolean; paper: Paper }) {
	const gaps = [
		{
			key: "gapX",
			label: booklet ? "가운데 간격" : "좌우 간격",
			used: paper.columns > 1,
		},
		{
			key: "gapY",
			label: booklet ? "가운데 간격" : "위아래 간격",
			used: paper.rows > 1,
		},
	] as const;
	const change = useChangePaper();
	const shown = gaps.filter(({ used }) => used);
	return shown.length === 0 ? null : (
		<div className="space-y-1.5">
			<ValueGrid>
				{shown.map(({ key, label }) => (
					<ValueField
						{...LIMITS.gap}
						key={key}
						label={label}
						onChange={(value, stepping) =>
							change({ [key]: value }, stepping ? key : null)
						}
						step={1}
						unit="mm"
						value={paper[key]}
					/>
				))}
			</ValueGrid>
			<p className="text-muted-foreground type-caption1 text-pretty">
				{booklet
					? "접는 선을 사이에 두고 두 쪽이 벌어집니다."
					: "칸과 칸 사이를 벌립니다."}
			</p>
		</div>
	);
}

const DIVISIONS = [
	{ key: "columns", label: "가로 칸 수" },
	{ key: "rows", label: "세로 칸 수" },
] as const;

function CustomGrid({ paper }: { paper: Paper }) {
	const change = useChangePaper();
	return (
		<Disclosure contentClassName="space-y-2 pt-2" label="칸 수 직접 정하기">
			<ValueGrid>
				{DIVISIONS.map(({ key, label }) => (
					<ValueField
						{...LIMITS[key]}
						integer
						key={key}
						label={label}
						onChange={(value, stepping) =>
							change({ [key]: value }, stepping ? key : null)
						}
						step={1}
						unit="개"
						value={paper[key]}
					/>
				))}
			</ValueGrid>
			<p className="text-muted-foreground type-caption1">
				한 칸이 {MIN_SLOT}mm보다 작아지는 값은 적용하지 않습니다.
			</p>
		</Disclosure>
	);
}
