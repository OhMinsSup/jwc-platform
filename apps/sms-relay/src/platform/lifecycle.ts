import { setTimeout as wait } from "node:timers/promises";

import type { Logger } from "./log";

/**
 * 정상 종료: 새 연결을 받지 않고 → 진행 중인 발송이 끝나길 기다리고 → DB를 닫는다.
 * 기다리는 시간은 Solapi 시간 제한(10초)보다 길게 잡는다. 넘으면 강제로 끝낸다(종료 코드 1).
 * 컨테이너 stop 유예 시간은 이 값보다 길어야 한다 (docker compose `stop_grace_period`).
 */

const SHUTDOWN_TIMEOUT_MS = 15_000;

export interface ShutdownDeps {
	closeServer: () => Promise<void>;
	closeStore: () => void;
	exit: (code: number) => void;
	log: Logger;
	timeoutMs?: number;
}

/** 시간 제한: ms 뒤 false. 먼저 끝나면 cancel로 타이머를 치운다 (프로세스를 붙잡지 않게 ref: false) */
function deadline(ms: number): { done: Promise<false>; cancel: () => void } {
	const controller = new AbortController();
	const done = wait(ms, false as const, {
		ref: false,
		signal: controller.signal,
	}).catch(() => false as const);
	return { done, cancel: () => controller.abort() };
}

/** 신호마다 부를 종료 함수. 두 번째 신호는 무시한다 */
export function createShutdown(
	deps: ShutdownDeps,
): (signal: string) => Promise<void> {
	let stopping = false;
	return async (signal) => {
		if (stopping) {
			return;
		}
		stopping = true;
		deps.log("relay.stopping", { signal });
		const limit = deadline(deps.timeoutMs ?? SHUTDOWN_TIMEOUT_MS);
		const closed = deps
			.closeServer()
			.then(() => true)
			.catch(() => false);
		const drained = await Promise.race([closed, limit.done]);
		limit.cancel();
		deps.closeStore();
		deps.log("relay.stopped", { drained });
		deps.exit(drained ? 0 : 1);
	};
}
