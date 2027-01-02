import { LIMITS } from "@jwc/print-editor/document";
import type { Arrange, Paper } from "@jwc/print-editor/document";
import { arrangeAll, changePaper, turnPaper } from "@jwc/print-editor/edits";
import { MIN_SLOT, slotSize } from "@jwc/print-editor/paper";
import { Section } from "@jwc/ui-patterns/components/form-controls";
import { SegmentedControl } from "@jwc/ui-patterns/components/segmented-control";
import type { ReactNode } from "react";

import { usePrintDocument, usePrintSession } from "./print-context";
import { SlotInspector } from "./slot-inspector";
import { ValueField } from "./value-field";

const ORIENTATIONS = [
	{ label: "가로", value: "landscape" },
	{ label: "세로", value: "portrait" },
] as const;
const ARRANGES = [
	{ label: "반복", value: "repeat" },
	{ label: "차례대로", value: "sequence" },
	{ label: "소책자", value: "booklet" },
] as const;
const ARRANGE_HINTS: Record<Arrange, string> = {
	booklet: "양면으로 인쇄해 반으로 접으면 보관함 차례가 쪽 차례가 됩니다.",
	repeat: "한 면을 같은 이미지로 채웁니다.",
	sequence: "빈 칸부터 차례대로 놓습니다.",
};
const SIDES = [
	{ label: "단면", value: "single" },
	{ label: "양면", value: "duplex" },
] as const;
const DIVISIONS = [
	{
		integer: true,
		key: "columns",
		label: "가로 칸",
		limits: LIMITS.columns,
		unit: "개",
	},
	{
		integer: true,
		key: "rows",
		label: "세로 칸",
		limits: LIMITS.rows,
		unit: "개",
	},
	{
		integer: false,
		key: "gapX",
		label: "가로 간격",
		limits: LIMITS.gap,
		unit: "mm",
	},
	{
		integer: false,
		key: "gapY",
		label: "세로 간격",
		limits: LIMITS.gap,
		unit: "mm",
	},
] as const;
const MARGIN_SIDES = [
	{ key: "top", label: "위 여백" },
	{ key: "bottom", label: "아래 여백" },
	{ key: "left", label: "왼쪽 여백" },
	{ key: "right", label: "오른쪽 여백" },
] as const;

export function Inspector() {
	return (
		<div className="min-w-0 space-y-4 lg:sticky lg:top-36 lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto">
			<SlotInspector />
			<PaperInspector />
		</div>
	);
}

/** 보이는 이름. 화면 낭독기는 컨트롤의 aria-label로 읽는다 */
function Option({ children, label }: { children: ReactNode; label: string }) {
	return (
		<div className="space-y-1.5">
			<p aria-hidden className="type-label2 font-medium">
				{label}
			</p>
			{children}
		</div>
	);
}

function PaperInspector() {
	const paper = usePrintDocument((doc) => doc.paper);
	const booklet = usePrintDocument((doc) => doc.arrange === "booklet");
	const { height, width } = slotSize(paper);
	return (
		<Section
			description={`한 칸 ${width.toFixed(1)} × ${height.toFixed(1)}mm`}
			title="용지"
		>
			<ArrangeOption />
			{booklet ? null : <SheetOptions orientation={paper.orientation} />}
			<DivisionValues booklet={booklet} paper={paper} />
			<MarginValues margin={paper.margin} />
			<p className="text-muted-foreground type-caption1">
				한 칸이 {MIN_SLOT}mm보다 작아지는 값은 적용하지 않습니다.
			</p>
		</Section>
	);
}

function ArrangeOption() {
	const session = usePrintSession();
	const arrange = usePrintDocument((doc) => doc.arrange);
	return (
		<Option label="놓는 법">
			<SegmentedControl
				label="놓는 법"
				onChange={(next) => session.edit((doc) => arrangeAll(doc, next))}
				segments={ARRANGES}
				value={arrange}
			/>
			<p className="text-muted-foreground type-caption1">
				{ARRANGE_HINTS[arrange]} 바꾸면 모든 이미지를 처음부터 다시 놓습니다.
			</p>
		</Option>
	);
}

/** 소책자에서는 A4 가로·양면으로 정해져 고를 것이 없다 */
function SheetOptions({ orientation }: { orientation: Paper["orientation"] }) {
	const session = usePrintSession();
	const sides = usePrintDocument((doc) => (doc.duplex ? "duplex" : "single"));
	return (
		<>
			<Option label="인쇄 면">
				<SegmentedControl
					label="인쇄 면"
					onChange={(next) =>
						session.edit((doc) => ({ ...doc, duplex: next === "duplex" }))
					}
					segments={SIDES}
					value={sides}
				/>
			</Option>
			<Option label="A4 방향">
				<SegmentedControl
					label="A4 방향"
					onChange={(next) => session.edit((doc) => turnPaper(doc, next))}
					segments={ORIENTATIONS}
					value={orientation}
				/>
			</Option>
		</>
	);
}

function useChangePaper() {
	const session = usePrintSession();
	return (patch: Partial<Paper>, key: string, stepping: boolean) =>
		session.edit(
			(doc) => changePaper(doc, patch),
			stepping ? `paper:${key}` : null,
		);
}

/** 소책자는 칸 수가 정해져 있어 접는 자리인 가로 간격만 바꾼다 */
function DivisionValues({
	booklet,
	paper,
}: {
	booklet: boolean;
	paper: Paper;
}) {
	const change = useChangePaper();
	const shown = DIVISIONS.filter(({ key }) => !booklet || key === "gapX");
	return (
		<div className="grid grid-cols-2 gap-3">
			{shown.map(({ integer, key, label, limits, unit }) => (
				<ValueField
					{...limits}
					integer={integer}
					key={key}
					label={label}
					onChange={(value, stepping) =>
						change({ [key]: value }, key, stepping)
					}
					step={1}
					unit={unit}
					value={paper[key]}
				/>
			))}
		</div>
	);
}

function MarginValues({ margin }: { margin: Paper["margin"] }) {
	const change = useChangePaper();
	const even = MARGIN_SIDES.every(({ key }) => margin[key] === margin.top);
	return (
		<div className="grid grid-cols-2 gap-3">
			<div className="col-span-2">
				<ValueField
					{...LIMITS.margin}
					label="네 변 여백"
					onChange={(value, stepping) => {
						const all = {
							bottom: value,
							left: value,
							right: value,
							top: value,
						};
						change({ margin: all }, "margin", stepping);
					}}
					step={1}
					unit="mm"
					value={even ? margin.top : null}
				/>
			</div>
			{MARGIN_SIDES.map(({ key, label }) => (
				<ValueField
					{...LIMITS.margin}
					key={key}
					label={label}
					onChange={(value, stepping) =>
						change({ margin: { ...margin, [key]: value } }, key, stepping)
					}
					step={1}
					unit="mm"
					value={margin[key]}
				/>
			))}
		</div>
	);
}
