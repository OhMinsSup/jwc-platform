import { cn, partClass } from "@jwc/ui/lib/utils";
import { Progress as UiProgress } from "@ui-sdk/react/progress";
import type { ComponentProps, ReactNode } from "react";

const RING_VIEWBOX = 40;
const RING_CENTER = 20;
const RING_RADIUS = 17.5;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function Progress({ className, ...props }: ComponentProps<typeof UiProgress>) {
	return (
		<UiProgress
			className={partClass(
				"inline-flex items-center justify-center",
				className,
			)}
			data-slot="progress"
			{...props}
		/>
	);
}

interface ProgressRingProps {
	ariaLabel?: string;
	children?: ReactNode;
	className?: string;
	max: number;
	value: number;
}

function RingSvg({ max, value }: { max: number; value: number }) {
	const safeMax = Math.max(max, 1);
	const ratio = Math.min(Math.max(value / safeMax, 0), 1);
	const offset = RING_CIRCUMFERENCE * (1 - ratio);
	return (
		<svg
			aria-hidden="true"
			className="pointer-events-none absolute inset-0 size-full -rotate-90"
			fill="none"
			viewBox={`0 0 ${RING_VIEWBOX} ${RING_VIEWBOX}`}
		>
			<circle
				className="stroke-border"
				cx={RING_CENTER}
				cy={RING_CENTER}
				r={RING_RADIUS}
				strokeWidth="2.5"
			/>
			<circle
				className="ob-progress-arc stroke-primary group-data-[complete]/ring:stroke-success"
				cx={RING_CENTER}
				cy={RING_CENTER}
				r={RING_RADIUS}
				strokeDasharray={RING_CIRCUMFERENCE}
				strokeDashoffset={offset}
				strokeLinecap="round"
				strokeWidth="2.5"
			/>
		</svg>
	);
}

/** @ui-sdk/react Progress 기반 원형 진행 링. ariaLabel이 있으면 progressbar 랜드마크로 노출한다. */
function ProgressRing({
	ariaLabel,
	children,
	className,
	max,
	value,
}: ProgressRingProps) {
	const safeMax = Math.max(max, 1);
	const complete = value >= safeMax;
	if (ariaLabel) {
		return (
			<Progress
				aria-label={ariaLabel}
				className={partClass(
					"group/ring relative inline-grid place-items-center",
					className,
				)}
				max={safeMax}
				value={value}
			>
				<RingSvg max={safeMax} value={value} />
				{children}
			</Progress>
		);
	}
	return (
		<span
			aria-hidden="true"
			className={cn(
				"group/ring relative inline-grid place-items-center",
				className,
			)}
			data-complete={complete ? "" : undefined}
		>
			<RingSvg max={safeMax} value={value} />
			{children}
		</span>
	);
}

export { ProgressRing };
