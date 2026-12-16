import { createMiddleware } from "@tanstack/react-start";

import { requireAdmin } from "./session";

/**
 * 모든 관리자 서버 함수 앞단: 세션 + 허용 목록 검사. context.admin으로 현재 관리자를 넘긴다.
 * TanStack Start 클라이언트 번들이 middleware 모듈을 유지하고 .server() 본문만 제거하므로,
 * 서버 전용 함수(currentAdminAccess 등)가 있는 session.ts와 분리해 두어야 클라이언트 번들에 서버 모듈이 섞이지 않는다.
 */
export const adminOnly = createMiddleware({ type: "function" }).server(
	async ({ next }) => await next({ context: { admin: await requireAdmin() } }),
);
