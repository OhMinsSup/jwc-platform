import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { useEffect } from "react";

import { ADMIN_AUTH_DESTINATIONS } from "../../../features/admin-access/domain/admin-auth";
import { getAdminAccessFn } from "../../../features/admin-access/functions";
import { identifyAdmin } from "../../../platform/analytics/client";
import { AdminShell } from "../../../platform/ui/admin-shell";

/**
 * /admin/* 보호 레이아웃. 세션 + 허용 목록 검사는 loader가 콘솔에 들어올 때 한 번 한다.
 * 콘솔 안의 화면 이동은 이 match를 유지하므로 다시 묻지 않고, 데이터 접근은 각 서버 함수의 adminOnly가 매번 검사한다.
 */
export const Route = createFileRoute("/admin/_console")({
	loader: async () => {
		const decision = await getAdminAccessFn();
		if (decision.kind !== "ready") {
			throw redirect({ to: ADMIN_AUTH_DESTINATIONS[decision.kind] });
		}
		return { admin: decision.admin };
	},
	component: ConsoleLayout,
});

function ConsoleLayout() {
	const { admin } = Route.useLoaderData();
	useEffect(() => {
		identifyAdmin(admin.id);
	}, [admin]);
	return (
		<AdminShell admin={admin}>
			<Outlet />
		</AdminShell>
	);
}
