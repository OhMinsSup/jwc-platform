import handler from "@tanstack/react-start/server-entry";

import { secureFetch } from "./src/platform/server/security/worker";
import { observeFetch } from "./src/platform/server/telemetry/worker";
import type { WorkerFetch } from "./src/platform/server/telemetry/worker";

/**
 * Workers는 fetch(request, env, ctx)로 부른다. TanStack Start 핸들러 타입은 (request, opts?)이지만
 * 런타임에는 Workers가 준 인자를 그대로 받는다.
 */
// oxlint-disable-next-line typescript/no-unsafe-type-assertion -- 위 설명: 런타임 호출 형태를 바꾸지 않으려고 Workers 시그니처로 본다
const startFetch = handler.fetch as unknown as WorkerFetch;

/**
 * Cloudflare Worker 엔트리.
 * scheduled/queue는 배포 때 void 래퍼가 crons/·queues/ 핸들러에 직접 연결하므로 여기서 내보내지 않는다 (ADR-0002).
 */
export default {
	// 바깥부터: 관측 범위(requestId) → 보안 판정/헤더 → TanStack Start
	fetch: observeFetch(secureFetch(startFetch)),
};
