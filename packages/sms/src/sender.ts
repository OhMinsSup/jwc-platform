import { importHmacKey } from "@jwc/common/crypto";
import { randomId } from "@jwc/common/encoding";
import { signedRequestHeaders } from "@jwc/common/signed-request";
import { createSolapiClient, messageIdOf } from "@jwc/solapi/client";
import type { SolapiClientDeps, SolapiCredentials } from "@jwc/solapi/client";

import {
	isRetryableStatus,
	RELAY_SEND_PATH,
	RelayReplyBodySchema,
	REQUEST_ID_HEADER,
} from "./relay";

/**
 * 문자 발송 seam. 어댑터는 Solapi 직접·중계 서버·로그 세 가지이고, 실패는 모두
 * `SmsSendError(retryable)` 하나로 알린다: 재시도할지는 호출자(큐)가 이 값만 보고 정한다.
 */

export interface SmsSendOptions {
	/** 같은 알림을 다시 보내도 한 번만 나가게 하는 키 (중계 서버가 24시간 기억). 없으면 중계 발송기가 무작위 키를 붙인다 */
	idempotencyKey?: string;
	/** 로그 상관관계 id */
	requestId?: string;
}

export interface SmsSender {
	send: (
		to: string,
		text: string,
		options?: SmsSendOptions,
	) => Promise<{ messageId: string }>;
}

export class SmsSendError extends Error {
	override name = "SmsSendError";
	readonly retryable: boolean;
	constructor(message: string, retryable: boolean) {
		super(message);
		this.retryable = retryable;
	}
}

export const loggingSender: SmsSender = {
	send: () => Promise.resolve({ messageId: "logged" }),
};

async function successOrThrow(
	response: Response,
	label: string,
): Promise<unknown> {
	if (!response.ok) {
		await response.body?.cancel().catch(() => null);
		throw new SmsSendError(
			`${label} HTTP ${response.status}`,
			isRetryableStatus(response.status),
		);
	}
	return await response.json().catch(() => null);
}

async function reach(
	label: string,
	request: () => Promise<Response>,
): Promise<Response> {
	try {
		return await request();
	} catch {
		throw new SmsSendError(`${label} unreachable`, true);
	}
}

export interface SolapiSenderConfig extends SolapiCredentials {
	sender: string;
}

const SOLAPI_TIMEOUT_MS = 10_000;

export function createSolapiSender(
	config: SolapiSenderConfig,
	deps: SolapiClientDeps = {},
): SmsSender {
	const client = createSolapiClient(config, deps);
	return {
		async send(to, text) {
			const response = await reach("Solapi", () =>
				client.send(
					{ to, from: config.sender, text },
					{ signal: AbortSignal.timeout(SOLAPI_TIMEOUT_MS) },
				),
			);
			return {
				messageId: messageIdOf(await successOrThrow(response, "Solapi")),
			};
		},
	};
}

export interface RelaySenderConfig {
	secret: string;
	url: string;
}

export interface RelaySenderDeps {
	fetch?: typeof fetch;
	now?: () => number;
	/** 호출자가 요청 id를 넘기지 않을 때 쓸 값 (지금 요청의 상관관계 id) */
	requestId?: () => string | undefined;
	timeoutMs?: number;
}

/** 중계 서버의 Solapi 시간 제한(SOLAPI_TIMEOUT_MS)보다 길게 기다린다 */
const RELAY_TIMEOUT_MS = 15_000;

function relayBody(to: string, text: string, options: SmsSendOptions): string {
	return JSON.stringify({
		to,
		text,
		idempotencyKey: options.idempotencyKey ?? randomId(),
	});
}

export function createRelaySender(
	config: RelaySenderConfig,
	deps: RelaySenderDeps = {},
): SmsSender {
	const fetchImpl = deps.fetch ?? fetch;
	const now = deps.now ?? Date.now;
	const url = new URL(RELAY_SEND_PATH, config.url).href;
	return {
		async send(to, text, options = {}) {
			const body = relayBody(to, text, options);
			const key = await importHmacKey(config.secret);
			const requestId = options.requestId ?? deps.requestId?.();
			const headers = {
				"content-type": "application/json",
				...(await signedRequestHeaders(key, body, now())),
				...(requestId ? { [REQUEST_ID_HEADER]: requestId } : {}),
			};
			const response = await reach("relay", () =>
				fetchImpl(url, {
					method: "POST",
					headers,
					body,
					signal: AbortSignal.timeout(deps.timeoutMs ?? RELAY_TIMEOUT_MS),
				}),
			);
			const parsed = RelayReplyBodySchema.safeParse(
				await successOrThrow(response, "relay"),
			);
			const messageId =
				parsed.success && "messageId" in parsed.data
					? parsed.data.messageId
					: "";
			return { messageId };
		},
	};
}
