import {
	SegmentedControlItem,
	SegmentedControlRoot,
} from "@jwc/ui/components/segmented-control";

interface Segment<V extends string> {
	/** 옆에 붙는 개수 */
	count?: number;
	label: string;
	value: V;
}

interface SegmentedControlProps<V extends string> {
	className?: string;
	label: string;
	onChange: (value: V) => void;
	segments: readonly Segment<V>[];
	/** 여러 값이 섞여 고른 것이 없으면 null */
	value: V | null;
}

/**
 * 필터/보기 전환. @ui-sdk/react SegmentedControl 기반이라 화살표 키 이동과 단일 선택 불변식이 기본 제공된다.
 */
export function SegmentedControl<V extends string>({
	className,
	label,
	segments,
	value,
	onChange,
}: SegmentedControlProps<V>) {
	return (
		<SegmentedControlRoot
			aria-label={label}
			className={className}
			onValueChange={(next) => {
				if (next !== null) {
					onChange(next);
				}
			}}
			value={value}
		>
			{segments.map((segment) => (
				<SegmentedControlItem key={segment.value} value={segment.value}>
					{segment.label}
					{segment.count !== undefined && (
						<span className="text-muted-foreground ml-1.5 text-xs tabular-nums">
							{segment.count}
						</span>
					)}
				</SegmentedControlItem>
			))}
		</SegmentedControlRoot>
	);
}
