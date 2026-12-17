import { messageIdOf } from "@jwc/solapi/client";
import type { SolapiClient, SolapiMessage } from "@jwc/solapi/client";

import type { UpstreamResult } from "../domain/upstream";

/**
 * Solapi를 한 번 부르고 결과를 판단 표(domain/upstream)가 읽는 형태로 바꾼다.
 * 시간 제한이 없으면 멈춘 연결 하나가 Worker 요청과 큐 소비자를 함께 붙잡는다.
 */

const UPSTREAM_TIMEOUT_MS = 10_000;

function isTimeout(error: unknown): boolean {
	return error instanceof Error && error.name === "TimeoutError";
}

async function readMessageId(response: Response): Promise<string> {
	// 이미 발송된 뒤라 본문을 못 읽어도 성공으로 본다 (실패로 보면 재시도가 중복 발송을 만든다)
	const json: unknown = await response.json().catch(() => null);
	return messageIdOf(json);
}

export async function callUpstream(
	solapi: SolapiClient,
	message: SolapiMessage,
	timeoutMs: number = UPSTREAM_TIMEOUT_MS,
): Promise<UpstreamResult> {
	let response: Response;
	try {
		response = await solapi.send(message, {
			signal: AbortSignal.timeout(timeoutMs),
		});
	} catch (error) {
		return { kind: isTimeout(error) ? "timeout" : "unreachable" };
	}
	if (!response.ok) {
		// 실패 본문은 쓰지 않는다. 연결을 바로 돌려주도록 버린다
		await response.body?.cancel().catch(() => null);
		return { kind: "response", status: response.status, messageId: "" };
	}
	return {
		kind: "response",
		status: response.status,
		messageId: await readMessageId(response),
	};
}
