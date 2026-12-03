import { createFileRoute, redirect } from "@tanstack/react-router";

import { ADMIN_AUTH_DESTINATIONS } from "../../features/admin-access/domain/admin-auth";
import { getAdminAccessFn } from "../../features/admin-access/functions";
import { TwoFactorSetup } from "../../features/admin-access/ui/two-factor-setup";

export const Route = createFileRoute("/admin/setup-two-factor")({
	head: () => ({ meta: [{ title: "2단계 인증 등록" }] }),
	beforeLoad: async () => {
		const decision = await getAdminAccessFn();
		if (decision.kind !== "setup_two_factor") {
			throw redirect({ to: ADMIN_AUTH_DESTINATIONS[decision.kind] });
		}
	},
	component: TwoFactorSetup,
});
