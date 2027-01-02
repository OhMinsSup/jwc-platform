import { Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";

/** 위젯 화면에서 Labs 목록으로 돌아가는 링크. compact면 아이콘만 보인다 */
export function BackToLabs({
	compact = false,
	label,
}: {
	compact?: boolean;
	label: string;
}) {
	return (
		<Link
			className="text-muted-foreground hover:text-foreground focus-visible:ring-ring type-label1 -my-2 -ml-1 inline-flex h-11 min-w-11 items-center gap-1 rounded-lg font-medium focus-visible:ring-2 focus-visible:outline-none"
			to="/lab"
		>
			<ChevronLeft
				aria-hidden
				className={compact ? "mx-auto size-6" : "size-4"}
			/>
			<span className={compact ? "sr-only" : "pr-2"}>{label}</span>
		</Link>
	);
}
