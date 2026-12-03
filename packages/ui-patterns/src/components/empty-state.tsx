import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

interface EmptyStateProps {
	/** 다음에 할 일 (버튼 등) */
	action?: ReactNode;
	description?: string;
	icon: LucideIcon;
	title: string;
}

/** 비어 있을 때 "왜 비었고 무엇을 하면 되는지"를 알려준다. 틀과 머리는 유지하고 한 문장 + 다음 행동 */
export function EmptyState({
	icon: Icon,
	title,
	description,
	action,
}: EmptyStateProps) {
	return (
		<div className="bg-card border-border flex flex-col items-center rounded-2xl border border-dashed px-6 py-12 text-center">
			<span
				aria-hidden
				className="bg-muted text-muted-foreground flex size-10 items-center justify-center rounded-xl"
			>
				<Icon className="size-5" />
			</span>
			<p className="type-body1 mt-3.5 font-semibold">{title}</p>
			{description && (
				<p className="text-muted-foreground type-label1 mt-1 max-w-sm">
					{description}
				</p>
			)}
			{Boolean(action) && <div className="mt-5">{action}</div>}
		</div>
	);
}
