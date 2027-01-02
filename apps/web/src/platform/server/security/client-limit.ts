import { clientIpOf } from "@jwc/security/rate-limit";
import { getRequestHeaders } from "@tanstack/react-start/server";

import type { RateLimitRule } from "./policy";
import { enforceRateLimit } from "./rate-limit";

/** 지금 서버 함수를 부른 클라이언트(IP)에 규칙을 건다 */
export function limitClient(rule: RateLimitRule): Promise<void> {
	return enforceRateLimit(rule, clientIpOf(getRequestHeaders()), Date.now());
}
