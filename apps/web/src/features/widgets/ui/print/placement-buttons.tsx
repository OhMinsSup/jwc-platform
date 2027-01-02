import type { Placement } from "@jwc/print-editor/document";
import { adjusted, aligned, normalizedAngle } from "@jwc/print-editor/geometry";
import type { Side, Spot } from "@jwc/print-editor/geometry";
import { Button } from "@jwc/ui/components/button";
import {
	AlignHorizontalJustifyCenter,
	AlignHorizontalJustifyEnd,
	AlignHorizontalJustifyStart,
	AlignVerticalJustifyCenter,
	AlignVerticalJustifyEnd,
	AlignVerticalJustifyStart,
	FlipHorizontal2,
	RotateCw,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Option } from "./choice";
import type { SelectedSlot } from "./print-context";
import { useChangeSlot } from "./use-change-slot";

const QUARTER_TURN = 90;

const ALIGNMENTS: readonly {
	icon: LucideIcon;
	label: string;
	side: { x?: Side; y?: Side };
}[] = [
	{ icon: AlignHorizontalJustifyStart, label: "왼쪽 맞춤", side: { x: -1 } },
	{ icon: AlignHorizontalJustifyCenter, label: "좌우 가운데", side: { x: 0 } },
	{ icon: AlignHorizontalJustifyEnd, label: "오른쪽 맞춤", side: { x: 1 } },
	{ icon: AlignVerticalJustifyStart, label: "위 맞춤", side: { y: -1 } },
	{ icon: AlignVerticalJustifyCenter, label: "위아래 가운데", side: { y: 0 } },
	{ icon: AlignVerticalJustifyEnd, label: "아래 맞춤", side: { y: 1 } },
];

function quarterTurned(placement: Placement, spot: Spot): Placement {
	const rotation = normalizedAngle(placement.rotation + QUARTER_TURN);
	return adjusted(placement, { rotation }, spot);
}

function mirrored(placement: Placement): Placement {
	return { ...placement, mirrored: !placement.mirrored };
}

/** 한 번 눌러 바꾸는 정렬·돌리기·뒤집기 */
export function PlacementButtons({ slot }: { slot: SelectedSlot }) {
	const change = useChangeSlot(slot);
	return (
		<>
			<Option label="정렬">
				<fieldset aria-label="정렬" className="grid min-w-0 grid-cols-6 gap-1">
					{ALIGNMENTS.map(({ icon: Icon, label, side }) => (
						<Button
							aria-label={label}
							className="w-full pointer-coarse:h-11"
							key={label}
							onClick={() =>
								change((current, spot) => aligned(current, side, spot))
							}
							size="icon"
							title={label}
							variant="outline"
						>
							<Icon aria-hidden />
						</Button>
					))}
				</fieldset>
			</Option>
			<div className="grid grid-cols-2 gap-2 pointer-coarse:*:h-11">
				<Button
					onClick={() => change(quarterTurned)}
					size="sm"
					variant="outline"
				>
					<RotateCw aria-hidden />
					90° 돌리기
				</Button>
				<Button
					aria-pressed={slot.placement.mirrored}
					onClick={() => change(mirrored)}
					size="sm"
					variant="outline"
				>
					<FlipHorizontal2 aria-hidden />
					좌우 뒤집기
				</Button>
			</div>
		</>
	);
}
