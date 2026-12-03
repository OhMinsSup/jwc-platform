import { cn } from "@jwc/ui/lib/utils";
import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/**
 * 어조 → Montage SectionMessage 표면/테두리/아이콘 색.
 * 8% 반투명 상태 면 + 연한 상태 테두리 + 16px 아이콘, 본문 글자는 가독성 높은 기본색을 유지한다.
 */
const TONES = {
	info: {
		box: "border-info-line bg-info-soft",
		icon: "text-info",
		Icon: Info,
	},
	success: {
		box: "border-success-line bg-success-soft",
		icon: "text-success",
		Icon: CircleCheck,
	},
	warning: {
		box: "border-warning-line bg-warning-soft",
		icon: "text-warning-accent",
		Icon: TriangleAlert,
	},
	danger: {
		box: "border-destructive-line bg-destructive-soft",
		icon: "text-destructive",
		Icon: CircleAlert,
	},
} as const satisfies Record<
	string,
	{ box: string; icon: string; Icon: LucideIcon }
>;

export type CalloutTone = keyof typeof TONES;

interface CalloutProps {
	children?: ReactNode;
	className?: string;
	/** 아이콘을 바꿀 때 (기본: 어조별 아이콘) */
	icon?: LucideIcon;
	/** 실패 알림은 "alert", 참고 안내는 "note" (기본: 없음) */
	role?: "alert" | "note" | "status";
	/** 굵은 한 줄 제목 (없으면 본문만) */
	title?: ReactNode;
	tone?: CalloutTone;
}

/** 안내/주의/오류 상자. 색 + 아이콘 + 글자로 구분한다 (색만으로 구분하지 않음) */
export function Callout({
	tone = "info",
	title,
	icon,
	role,
	className,
	children,
}: CalloutProps) {
	const style = TONES[tone];
	const Icon = icon ?? style.Icon;
	return (
		<div
			className={cn(
				"type-label1 flex gap-2.5 rounded-xl border px-4 py-3",
				style.box,
				className,
			)}
			role={role}
		>
			<Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", style.icon)} />
			<div className="min-w-0 flex-1 space-y-1.5">
				{Boolean(title) && <p className="font-semibold">{title}</p>}
				{children}
			</div>
		</div>
	);
}
