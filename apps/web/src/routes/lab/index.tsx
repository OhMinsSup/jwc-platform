import { PageHeader } from "@jwc/ui-patterns/components/page-header";
import { createFileRoute } from "@tanstack/react-router";

import { WIDGETS } from "../../features/widgets/catalog";
import { WidgetList } from "../../features/widgets/ui/widget-list";
import { pageMeta } from "../../platform/metadata";

const DESCRIPTION =
	"브라우저에서만 동작하는 위젯 모음입니다. 입력한 내용은 이 기기에만 저장됩니다.";

export const Route = createFileRoute("/lab/")({
	head: () => ({
		meta: pageMeta({ title: "위젯", description: DESCRIPTION }),
	}),
	component: LabPage,
});

function LabPage() {
	return (
		<div className="mx-auto max-w-5xl space-y-8">
			<PageHeader description={DESCRIPTION} title="위젯" />
			<WidgetList widgets={WIDGETS} />
		</div>
	);
}
