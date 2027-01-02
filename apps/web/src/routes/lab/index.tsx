import { PageHeader } from "@jwc/ui-patterns/components/page-header";
import { createFileRoute } from "@tanstack/react-router";

import { WIDGETS } from "../../features/widgets/catalog";
import { WidgetList } from "../../features/widgets/ui/widget-list";
import { pageMeta } from "../../platform/metadata";

const DESCRIPTION =
	"직접 만든 작은 도구 모음입니다. 올린 파일과 작업은 이 기기에만 저장됩니다.";

export const Route = createFileRoute("/lab/")({
	head: () => ({
		meta: pageMeta({ title: "Labs", description: DESCRIPTION }),
	}),
	component: LabPage,
});

function LabPage() {
	return (
		<div className="mx-auto max-w-5xl space-y-8">
			<PageHeader description={DESCRIPTION} title="Labs" />
			<WidgetList widgets={WIDGETS} />
		</div>
	);
}
