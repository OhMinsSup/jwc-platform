import { PageHeader } from "@jwc/ui-patterns/components/page-header";
import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import {
	Tabs,
	TabsContent,
	TabsList,
	TabsTrigger,
} from "@jwc/ui/components/tabs";
import { createFileRoute } from "@tanstack/react-router";

import { ControlsSection } from "../features/design-system/ui/controls-section";
import { FoundationsSection } from "../features/design-system/ui/foundations-section";
import { OverlaysSection } from "../features/design-system/ui/overlays-section";
import { PatternsSection } from "../features/design-system/ui/patterns-section";
import { pageMeta } from "../platform/metadata";
import { PublicShell } from "../platform/ui/public-shell";

/**
 * Formpass × Wanted Montage v4.4.0 라이브 디자인 시스템 카탈로그.
 * root 기본값(noindex, nofollow)과 robots.txt 차단을 유지해 검색에 노출하지 않는다.
 */
export const Route = createFileRoute("/design-system")({
	head: () => ({
		meta: pageMeta({
			title: "디자인 시스템",
			description:
				"Formpass × Wanted Montage v4.4.0 시맨틱 토큰, 타이포그래피, UI 컴포넌트 카탈로그입니다.",
		}),
	}),
	component: DesignSystemPage,
});

function DesignSystemPage() {
	return (
		<PublicShell width="max-w-5xl">
			<div className="space-y-8">
				<PageHeader
					actions={
						<div className="flex items-center gap-2">
							<StatusBadge label="Montage v4.4.0" tone="brand" />
							<StatusBadge label="WCAG AA" tone="positive" />
						</div>
					}
					description="Tailwind v4 CSS-first 단일 토큰 심과 @ui-sdk/react 적응형 컴포넌트로 구성한 Formpass 디자인 시스템 카탈로그입니다."
					title="Formpass 디자인 시스템"
				/>

				<Tabs defaultValue="all">
					<TabsList className="w-full justify-start overflow-x-auto sm:w-fit">
						<TabsTrigger value="all">전체 보기</TabsTrigger>
						<TabsTrigger value="foundations">파운데이션</TabsTrigger>
						<TabsTrigger value="controls">컨트롤</TabsTrigger>
						<TabsTrigger value="overlays">오버레이</TabsTrigger>
						<TabsTrigger value="patterns">패턴</TabsTrigger>
					</TabsList>

					<TabsContent className="mt-6 space-y-8" value="all">
						<FoundationsSection />
						<ControlsSection />
						<OverlaysSection />
						<PatternsSection />
					</TabsContent>
					<TabsContent className="mt-6" value="foundations">
						<FoundationsSection />
					</TabsContent>
					<TabsContent className="mt-6" value="controls">
						<ControlsSection />
					</TabsContent>
					<TabsContent className="mt-6" value="overlays">
						<OverlaysSection />
					</TabsContent>
					<TabsContent className="mt-6" value="patterns">
						<PatternsSection />
					</TabsContent>
				</Tabs>
			</div>
		</PublicShell>
	);
}
