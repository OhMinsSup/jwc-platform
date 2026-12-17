import { EmptyState } from "@jwc/ui-patterns/components/empty-state";
import { Link } from "@tanstack/react-router";
import { ChevronRight, ReceiptText, Smartphone } from "lucide-react";

import { useDeviceSubmissions } from "./device-submissions";

/**
 * 이 기기(브라우저)에서 신청하거나 열어 본 신청 내역. 브라우저 저장소에만 있어 서버는 모른다.
 * SSR에서는 빈 목록으로 그리고, 하이드레이션 뒤 저장소 값으로 바뀐다.
 */
export function DeviceSubmissionList() {
	const items = useDeviceSubmissions();
	if (items.length === 0) {
		return (
			<EmptyState
				description="이 브라우저에서 신청하면 여기에 모아 보여 드립니다."
				icon={Smartphone}
				title="이 기기에서 신청한 내역이 없습니다"
			/>
		);
	}
	return (
		<ul className="grid gap-2">
			{items.map((item) => (
				<li key={item.submissionId}>
					<Link
						className="bg-card border-border hover:border-border-strong focus-visible:ring-ring-halo flex items-center justify-between gap-3 rounded-2xl border px-4 py-3.5 transition-colors focus-visible:ring-3 focus-visible:outline-none sm:px-5"
						params={{ id: item.submissionId }}
						to="/r/$id"
					>
						<span className="flex min-w-0 items-center gap-3">
							<ReceiptText
								aria-hidden
								className="text-muted-foreground size-5 shrink-0"
							/>
							<span className="type-body2 truncate font-semibold">
								{item.formTitle}
							</span>
						</span>
						<ChevronRight
							aria-hidden
							className="text-faint-foreground size-4 shrink-0"
						/>
					</Link>
				</li>
			))}
		</ul>
	);
}
