import { cn } from "@jwc/ui/lib/utils";

/** Montage ContentBadge 의미 어조. 도메인은 CSS 클래스 대신 의미 어조만 전달한다. */
const TONES = {
	neutral: {
		badge: "bg-muted text-muted-foreground",
		dot: "bg-faint-foreground",
	},
	positive: {
		badge: "bg-success-soft text-success-ink",
		dot: "bg-success",
	},
	cautionary: {
		badge: "bg-warning-soft text-warning",
		dot: "bg-warning-accent",
	},
	negative: {
		badge: "bg-destructive-soft text-destructive-ink",
		dot: "bg-destructive",
	},
	brand: {
		badge: "bg-info-soft text-info-ink",
		dot: "bg-primary",
	},
} as const;

export type StatusTone = keyof typeof TONES;

export interface StatusBadgeProps {
	className?: string;
	/** 마우스를 올렸을 때 설명 */
	hint?: string;
	label: string;
	/** 앞쪽 상태 점 표시 여부 (기본: 표시) */
	showDot?: boolean;
	/** 의미 어조 (기본: neutral) */
	tone?: StatusTone;
}

/** 색 + 점 + 글자: 색만으로 상태를 구분하지 않는다 (Montage ContentBadge 규격) */
export function StatusBadge({
	label,
	hint,
	tone = "neutral",
	showDot = true,
	className,
}: StatusBadgeProps) {
	const style = TONES[tone];
	return (
		<span
			className={cn(
				"type-caption1 inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 font-semibold",
				style.badge,
				className,
			)}
			title={hint}
		>
			{showDot && (
				<span
					aria-hidden
					className={cn("size-1.5 shrink-0 rounded-full", style.dot)}
				/>
			)}
			{label}
		</span>
	);
}
