import { queryOptions } from "@tanstack/react-query";

import { listAuditFn, listInvitesFn } from "./functions";

export const adminAccessQueryKeys = {
	all: ["admin-access"] as const,
	invites: () => [...adminAccessQueryKeys.all, "invites"] as const,
	audit: () => [...adminAccessQueryKeys.all, "audit"] as const,
};

export function invitesQueryOptions() {
	return queryOptions({
		queryKey: adminAccessQueryKeys.invites(),
		queryFn: () => listInvitesFn(),
	});
}

export function auditQueryOptions() {
	return queryOptions({
		queryKey: adminAccessQueryKeys.audit(),
		queryFn: () => listAuditFn(),
	});
}
