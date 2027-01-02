import { PageHeader } from "@jwc/ui-patterns/components/page-header";
import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft } from "lucide-react";

import { PrintEditor } from "../../features/widgets/ui/print/print-editor";
import { pageMeta } from "../../platform/metadata";

const DESCRIPTION =
	"이미지를 용지에 맞게 놓고, 여러 장·양면·소책자로 인쇄합니다. 작업은 이 기기에만 저장합니다.";

export const Route = createFileRoute("/lab/print")({
	head: () => ({
		meta: pageMeta({ title: "이미지 인쇄 편집기", description: DESCRIPTION }),
	}),
	component: PrintPage,
});

function PrintPage() {
	return (
		<div className="space-y-4">
			<PageHeader
				description={DESCRIPTION}
				eyebrow={
					<Link
						className="text-muted-foreground hover:text-foreground focus-visible:ring-ring type-label1 -my-2 -ml-1 inline-flex h-11 items-center gap-1 rounded-lg pr-2 font-medium focus-visible:ring-2 focus-visible:outline-none"
						to="/lab"
					>
						<ChevronLeft aria-hidden className="size-4" />
						Labs 목록
					</Link>
				}
				title="이미지 인쇄 편집기"
			/>
			<PrintEditor />
		</div>
	);
}
