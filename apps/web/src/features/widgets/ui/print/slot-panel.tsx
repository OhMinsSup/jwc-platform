import { LIMITS, slotKey } from "@jwc/print-editor/document";
import type { Placement } from "@jwc/print-editor/document";
import { copyEditToAll } from "@jwc/print-editor/edit-all";
import { clearSlot, fillSheet } from "@jwc/print-editor/edits";
import {
	adjusted,
	cropOf,
	dpiOf,
	fitted,
	normalizedAngle,
	printedSize,
} from "@jwc/print-editor/geometry";
import type { Spot } from "@jwc/print-editor/geometry";
import { resetPlacement } from "@jwc/print-editor/reset";
import { Button } from "@jwc/ui/components/button";
import { Slider } from "@jwc/ui/components/slider";
import { CopyCheck, Images, Trash2 } from "lucide-react";

import { Choice } from "./choice";
import { FITS } from "./choices";
import { EditorPanel } from "./editor-panel";
import { PlacementButtons } from "./placement-buttons";
import {
	usePrintDocument,
	usePrintSession,
	usePrintState,
	useSelectedSlot,
} from "./print-context";
import type { SelectedSlot } from "./print-context";
import { useChangeSlot } from "./use-change-slot";
import { zoomKey } from "./use-slot-gestures";
import { ValueField, ValueGrid } from "./value-field";

/** 이보다 낮으면 종이에서 흐리게 보인다 */
const CLEAR_DPI = 150;
/** 막대는 자주 쓰는 범위만. 더 작거나 큰 값은 숫자로 넣는다 */
const SLIDER = { max: 300, min: 50 } as const;

/** 고른 칸의 이미지 편집 */
export function SlotPanel() {
	const slot = useSelectedSlot();
	if (slot === null) {
		return (
			<EditorPanel title="고른 이미지">
				<p className="text-muted-foreground type-label1 text-pretty">
					용지에서 이미지를 누르면 크기·위치·각도를 바꿀 수 있습니다.
				</p>
			</EditorPanel>
		);
	}
	return (
		<EditorPanel
			description={slot.name}
			reset={(doc) => resetPlacement(doc, slot.at)}
			title="고른 이미지"
		>
			<FitChoice slot={slot} />
			<ZoomControls key={slotKey(slot.at)} slot={slot} />
			<PlacementButtons slot={slot} />
			<TransformValues key={`values:${slotKey(slot.at)}`} slot={slot} />
			<SlotActions slot={slot} />
			<PrintQuality slot={slot} />
			<p className="text-muted-foreground type-caption1 pointer-coarse:hidden">
				끌면 빈틈이 생기지 않는 데까지 움직입니다. 방향키는 1mm(Shift 10mm, Alt
				0.1mm), + − 는 1%씩(Shift 10%) 바꿉니다.
			</p>
		</EditorPanel>
	);
}

function FitChoice({ slot }: { slot: SelectedSlot }) {
	const change = useChangeSlot(slot);
	return (
		<Choice
			choices={FITS}
			label="맞춤"
			onChange={(fit) => change((current, spot) => fitted(current, fit, spot))}
			value={slot.placement.fit}
		/>
	);
}

function ZoomControls({ slot }: { slot: SelectedSlot }) {
	const change = useChangeSlot(slot);
	const percent = slot.placement.zoom * 100;
	const setZoom = (value: number, merges: boolean) =>
		change(
			(current, spot) => adjusted(current, { zoom: value / 100 }, spot),
			merges ? zoomKey(slot.at) : null,
		);
	return (
		<div className="grid grid-cols-2 items-end gap-3 pointer-coarse:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
			<ValueField
				initial={100}
				label="크기"
				max={LIMITS.zoom.max * 100}
				min={LIMITS.zoom.min * 100}
				onChange={setZoom}
				step={1}
				unit="%"
				value={percent}
			/>
			<Slider
				label="크기 막대"
				max={SLIDER.max}
				min={SLIDER.min}
				onValueChange={(next) => setZoom(next, true)}
				value={Math.min(SLIDER.max, Math.max(SLIDER.min, percent))}
			/>
		</div>
	);
}

interface ValueSpec {
	apply: (placement: Placement, value: number, spot: Spot) => Placement;
	key: "offsetX" | "offsetY" | "rotation";
	label: string;
	max: number;
	min: number;
	unit: string;
}

const VALUES: readonly ValueSpec[] = [
	{
		...LIMITS.offset,
		apply: (placement, offsetX) => ({ ...placement, offsetX }),
		key: "offsetX",
		label: "좌우 위치",
		unit: "mm",
	},
	{
		...LIMITS.offset,
		apply: (placement, offsetY) => ({ ...placement, offsetY }),
		key: "offsetY",
		label: "위아래 위치",
		unit: "mm",
	},
	{
		apply: (placement, value, spot) =>
			adjusted(placement, { rotation: normalizedAngle(value) }, spot),
		key: "rotation",
		label: "각도",
		max: 360,
		min: -360,
		unit: "°",
	},
];

function TransformValues({ slot }: { slot: SelectedSlot }) {
	const change = useChangeSlot(slot);
	return (
		<ValueGrid>
			{VALUES.map(({ apply, key, ...field }) => (
				<ValueField
					{...field}
					initial={0}
					key={key}
					onChange={(value, stepping) =>
						change(
							(current, spot) => apply(current, value, spot),
							stepping ? `${key}:${slotKey(slot.at)}` : null,
						)
					}
					step={1}
					value={slot.placement[key]}
				/>
			))}
		</ValueGrid>
	);
}

function SlotActions({ slot: { at } }: { slot: SelectedSlot }) {
	const session = usePrintSession();
	const booklet = usePrintDocument((doc) => doc.arrange === "booklet");
	return (
		<div className="grid gap-2 *:justify-start pointer-coarse:*:h-11">
			<Button
				onClick={() => session.edit((doc) => copyEditToAll(doc, at))}
				size="sm"
				variant="outline"
			>
				<CopyCheck aria-hidden />
				모든 이미지에 같은 편집
			</Button>
			{/* 소책자에서 한 면을 같은 이미지로 채우면 쪽 순서가 깨진다 */}
			{booklet ? null : (
				<Button
					onClick={() => session.edit((doc) => fillSheet(doc, at))}
					size="sm"
					variant="outline"
				>
					<Images aria-hidden />이 면을 이 이미지로 채우기
				</Button>
			)}
			<Button
				onClick={() => session.edit((doc) => clearSlot(doc, at))}
				size="sm"
				variant="destructive"
			>
				<Trash2 aria-hidden />칸 비우기
			</Button>
		</div>
	);
}

function percentText(ratio: number): string {
	return `${(ratio * 100).toFixed(1)}%`;
}

function PrintQuality({
	slot: { imageId, placement, spot },
}: {
	slot: SelectedSlot;
}) {
	const made = usePrintState(({ renditions }) => renditions.get(imageId));
	const kept = made?.enough ? made.width / spot.image.width : 1;
	const crop = cropOf(placement, spot);
	const dpi = Math.round(dpiOf(placement, spot) * kept);
	const { height, width } = printedSize(placement, spot);
	return (
		<dl className="type-label2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 tabular-nums">
			<dt className="text-muted-foreground">인쇄 크기</dt>
			<dd>
				{width.toFixed(1)} × {height.toFixed(1)}mm
			</dd>
			<dt className="text-muted-foreground">좌우 잘림</dt>
			<dd>{percentText(crop.horizontal)}</dd>
			<dt className="text-muted-foreground">위아래 잘림</dt>
			<dd>{percentText(crop.vertical)}</dd>
			<dt className="text-muted-foreground">해상도</dt>
			<dd>
				{dpi}dpi
				{dpi < CLEAR_DPI && (
					<span className="text-destructive-ink"> 흐릴 수 있음</span>
				)}
			</dd>
		</dl>
	);
}
