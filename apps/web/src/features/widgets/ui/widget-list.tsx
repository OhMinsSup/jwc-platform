import { EmptyState } from "@jwc/ui-patterns/components/empty-state";
import { Link } from "@tanstack/react-router";
import { Blocks } from "lucide-react";

import type { Widget } from "../catalog";

export function WidgetList({ widgets }: { widgets: readonly Widget[] }) {
	if (widgets.length === 0) {
		return (
			<EmptyState
				description="위젯을 만들어 배포하면 여기에 보입니다."
				icon={Blocks}
				title="아직 위젯이 없습니다"
			/>
		);
	}
	return (
		<ul className="grid gap-3 sm:grid-cols-2">
			{widgets.map((widget) => (
				<WidgetCard key={widget.to} widget={widget} />
			))}
		</ul>
	);
}

/** 링크는 이름 하나에만 두고 after로 카드 전체를 덮는다 (화면 낭독기에는 링크 하나로 읽힌다) */
function WidgetCard({ widget }: { widget: Widget }) {
	return (
		<li className="bg-card border-border hover:border-border-strong hover:shadow-elev-xs relative rounded-2xl border p-5 transition-all">
			<h2 className="type-headline1 font-bold">
				<Link
					className="focus-visible:after:ring-ring after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2"
					to={widget.to}
				>
					{widget.name}
				</Link>
			</h2>
			<p className="text-muted-foreground type-body2 mt-1">
				{widget.description}
			</p>
		</li>
	);
}
