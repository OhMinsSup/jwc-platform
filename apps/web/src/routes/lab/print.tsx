import { PageHeader } from "@jwc/ui-patterns/components/page-header";
import { createFileRoute } from "@tanstack/react-router";

import { BackToLabs } from "../../features/widgets/ui/back-to-labs";
import { PrintEditor } from "../../features/widgets/ui/print/print-editor";
import { pageMeta } from "../../platform/metadata";
import { PublicShell } from "../../platform/ui/public-shell";

const TITLE = "이미지 인쇄 편집기";
const DESCRIPTION =
	"이미지를 용지에 맞게 놓고, 여러 장·양면·소책자로 인쇄합니다. 작업은 이 기기에만 저장합니다.";

export const Route = createFileRoute("/lab/print")({
	head: () => ({
		meta: pageMeta({ title: TITLE, description: DESCRIPTION }),
	}),
	component: PrintPage,
});

function PrintPage() {
	return (
		<PublicShell immersive width="max-w-7xl">
			{/* 작은 화면의 제목과 돌아가기는 편집기의 도구 줄이 맡는다 */}
			<div className="mb-4 max-lg:hidden">
				<PageHeader
					description={DESCRIPTION}
					eyebrow={<BackToLabs label="Labs 목록" />}
					title={TITLE}
				/>
			</div>
			<PrintEditor title={TITLE} />
		</PublicShell>
	);
}
