import { PageHeader } from "@jwc/ui-patterns/components/page-header";
import { createFileRoute } from "@tanstack/react-router";

import { PrintEditor } from "../../features/widgets/ui/print/print-editor";
import { pageMeta } from "../../platform/metadata";

const DESCRIPTION =
	"A4 용지에 이미지를 놓고 다듬어 여백 없이 인쇄합니다. 작업은 이 기기에만 저장합니다.";

export const Route = createFileRoute("/lab/print")({
	head: () => ({
		meta: pageMeta({ title: "이미지 인쇄 편집기", description: DESCRIPTION }),
	}),
	component: PrintPage,
});

function PrintPage() {
	return (
		<div className="space-y-4">
			<PageHeader description={DESCRIPTION} title="이미지 인쇄 편집기" />
			<PrintEditor />
		</div>
	);
}
