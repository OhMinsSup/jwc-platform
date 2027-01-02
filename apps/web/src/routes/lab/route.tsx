import { createFileRoute, Outlet } from "@tanstack/react-router";

import { PublicShell } from "../../platform/ui/public-shell";

/**
 * /lab/* 위젯 공통 틀. 위젯은 서버 함수 없이 브라우저에서만 동작하고 데이터도 이 기기에만 둔다.
 * root 기본값(noindex, nofollow)과 robots.txt 차단을 유지해 검색에 노출하지 않는다.
 */
export const Route = createFileRoute("/lab")({
	component: LabLayout,
});

function LabLayout() {
	return (
		<PublicShell stickyHeader={false} width="max-w-7xl">
			<Outlet />
		</PublicShell>
	);
}
