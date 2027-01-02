import { buildWebPushRequest } from "./crypto";
import type { VapidConfig } from "./crypto";
import type { WebPushSubscription } from "./subscription";

/**
 * Web Push HTTP 발송 어댑터.
 * 404/410 응답은 만료된 구독("gone")으로 돌려보낸다.
 */

export type PushDeliveryOutcome = "sent" | "logged" | "gone";

export interface PushSender {
	send: (
		subscription: WebPushSubscription,
		payload: unknown,
	) => Promise<PushDeliveryOutcome>;
}

export class PushSendError extends Error {
	override name = "PushSendError";
	readonly retryable: boolean;
	readonly status: number;

	constructor(status: number, retryable: boolean, message: string) {
		super(message);
		this.status = status;
		this.retryable = retryable;
	}
}

const PUSH_TIMEOUT_MS = 10_000;

function isGoneStatus(status: number): boolean {
	return status === 404 || status === 410;
}

function isRetryableStatus(status: number): boolean {
	return status === 429 || status >= 500;
}

export const loggingPushSender: PushSender = {
	send: () => Promise.resolve("logged"),
};

function isRedirectResponse(response: Response): boolean {
	return (
		response.type === "opaqueredirect" ||
		(response.status >= 300 && response.status < 400)
	);
}

function classifyPushResponse(response: Response): PushDeliveryOutcome {
	if (isRedirectResponse(response)) {
		throw new PushSendError(
			response.status || 302,
			false,
			"웹푸시 리다이렉트는 허용되지 않습니다",
		);
	}
	if (response.ok) {
		return "sent";
	}
	if (isGoneStatus(response.status)) {
		return "gone";
	}
	throw new PushSendError(
		response.status,
		isRetryableStatus(response.status),
		`웹푸시 서버 응답 오류 (${response.status})`,
	);
}

export function createWebPushSender(
	vapid: VapidConfig,
	fetchImpl: typeof fetch = fetch,
): PushSender {
	return {
		async send(subscription, payload) {
			const request = await buildWebPushRequest(subscription, payload, vapid);
			try {
				const response = await fetchImpl(request.url, {
					body: request.body,
					headers: request.headers,
					method: "POST",
					redirect: "manual",
					signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
				});
				return classifyPushResponse(response);
			} catch (error) {
				if (error instanceof PushSendError) {
					throw error;
				}
				throw new PushSendError(
					0,
					true,
					error instanceof Error ? error.message : "웹푸시 전송 네트워크 오류",
				);
			}
		},
	};
}
