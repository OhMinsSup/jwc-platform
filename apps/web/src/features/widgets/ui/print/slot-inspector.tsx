import { LIMITS, slotKey } from "@jwc/print-editor/document";
import type { Placement } from "@jwc/print-editor/document";
import { changePlacement, clearSlot, fillSheet } from "@jwc/print-editor/edits";
import {
	adjusted,
	cropOf,
	dpiOf,
	normalizedAngle,
	printedSize,
} from "@jwc/print-editor/geometry";
import type { Spot } from "@jwc/print-editor/geometry";
import { Section } from "@jwc/ui-patterns/components/form-controls";
import { SegmentedControl } from "@jwc/ui-patterns/components/segmented-control";
import { Button } from "@jwc/ui/components/button";
import { CopyCheck, LocateFixed, RotateCw, Trash2 } from "lucide-react";

import { usePrintSession, useSelectedSlot } from "./print-context";
import type { SelectedSlot } from "./print-context";
import { zoomKey } from "./use-slot-gestures";
import { ValueField } from "./value-field";

/** 이보다 낮으면 종이에서 흐리게 보인다 */
const CLEAR_DPI = 150;
const QUARTER_TURN = 90;
/** 막대는 자주 쓰는 범위만. 더 작거나 큰 값은 숫자로 넣는다 */
const SLIDER = { max: 300, min: 50 } as const;

const FITS = [
	{ label: "꽉 채우기", value: "cover" },
	{ label: "전체 보이기", value: "contain" },
] as const;

type Change = (placement: Placement, spot: Spot) => Placement;

/** 고른 칸의 이미지 편집 */
export function SlotInspector() {
	const slot = useSelectedSlot();
	if (slot === null) {
		return (
			<Section
				description="용지에서 이미지를 누르면 위치·크기·각도를 바꿀 수 있습니다."
				title="고른 칸"
			/>
		);
	}
	const { at, name } = slot;
	return (
		<Section description={name} title="고른 칸">
			<PlacementControls key={slotKey(at)} slot={slot} />
			<SlotActions slot={slot} />
			<PrintQuality slot={slot} />
			<p className="text-muted-foreground type-caption1">
				끌면 빈틈이 생기지 않는 데까지 움직입니다. 방향키는 1mm(Shift 10mm, Alt
				0.1mm), + − 는 1%씩(Shift 10%) 바꿉니다.
			</p>
		</Section>
	);
}

/** 고른 칸의 배치를 바꾼다. mergeKey가 이어지면 한 번에 되돌린다 */
function useChangeSlot({ at }: SelectedSlot) {
	const session = usePrintSession();
	return (next: Change, mergeKey: string | null = null) =>
		session.edit((doc) => changePlacement(doc, at, next), mergeKey);
}

function PlacementControls({ slot }: { slot: SelectedSlot }) {
	const change = useChangeSlot(slot);
	return (
		<>
			<SegmentedControl
				label="맞춤"
				onChange={(fit) =>
					change((current, spot) => adjusted(current, { fit, zoom: 1 }, spot))
				}
				segments={FITS}
				value={slot.placement.fit}
			/>
			<ZoomControls slot={slot} />
			<TransformValues slot={slot} />
		</>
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
		<div className="grid grid-cols-2 items-end gap-3">
			<ValueField
				label="확대"
				max={LIMITS.zoom.max * 100}
				min={LIMITS.zoom.min * 100}
				onChange={setZoom}
				step={1}
				unit="%"
				value={percent}
			/>
			<input
				aria-label="확대 막대"
				className="accent-primary h-9 w-full min-w-0 cursor-pointer"
				max={SLIDER.max}
				min={SLIDER.min}
				onChange={(event) => setZoom(event.target.valueAsNumber, true)}
				type="range"
				value={percent}
			/>
		</div>
	);
}

const OFFSETS = [
	{ axis: "offsetX", label: "가로 위치" },
	{ axis: "offsetY", label: "세로 위치" },
] as const;

function TransformValues({ slot }: { slot: SelectedSlot }) {
	const change = useChangeSlot(slot);
	const { at, placement } = slot;
	const id = slotKey(at);
	return (
		<div className="grid grid-cols-2 gap-3">
			{OFFSETS.map(({ axis, label }) => (
				<ValueField
					{...LIMITS.offset}
					key={axis}
					label={label}
					onChange={(value, stepping) =>
						change(
							(current) => ({ ...current, [axis]: value }),
							stepping ? `${axis}:${id}` : null,
						)
					}
					step={1}
					unit="mm"
					value={placement[axis]}
				/>
			))}
			<ValueField
				label="각도"
				max={360}
				min={-360}
				onChange={(value, stepping) =>
					change(
						(current, spot) =>
							adjusted(current, { rotation: normalizedAngle(value) }, spot),
						stepping ? `angle:${id}` : null,
					)
				}
				step={1}
				unit="°"
				value={placement.rotation}
			/>
		</div>
	);
}

function centered(placement: Placement): Placement {
	return { ...placement, offsetX: 0, offsetY: 0 };
}

function quarterTurned(placement: Placement, spot: Spot): Placement {
	const rotation = normalizedAngle(placement.rotation + QUARTER_TURN);
	return adjusted(placement, { rotation }, spot);
}

function SlotActions({ slot }: { slot: SelectedSlot }) {
	const session = usePrintSession();
	const change = useChangeSlot(slot);
	const { at } = slot;
	return (
		<div className="flex flex-wrap gap-2">
			<Button onClick={() => change(quarterTurned)} size="sm" variant="outline">
				<RotateCw aria-hidden />
				90° 돌리기
			</Button>
			<Button onClick={() => change(centered)} size="sm" variant="outline">
				<LocateFixed aria-hidden />
				가운데로
			</Button>
			<Button
				onClick={() => session.edit((doc) => fillSheet(doc, at))}
				size="sm"
				variant="outline"
			>
				<CopyCheck aria-hidden />이 장에 모두 적용
			</Button>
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

function PrintQuality({ slot: { placement, spot } }: { slot: SelectedSlot }) {
	const crop = cropOf(placement, spot);
	const dpi = Math.round(dpiOf(placement, spot));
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
