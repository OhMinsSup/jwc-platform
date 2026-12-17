import { hmacHex, importHmacKey } from "@jwc/common/crypto";
import { bytesToHex } from "@jwc/common/encoding";
import { z } from "zod";

/**
 * Solapi 문자 발송 v4 REST 클라이언트. SDK는 Node 전용이라 fetch로 직접 부른다.
 * 인증: HMAC-SHA256(apiSecret, date + salt) — https://developers.solapi.com 의 v4 인증 규격.
 * 응답을 해석하지 않고 그대로 돌려준다: 재시도 판단은 부르는 쪽(Worker 발송기, 중계 서버)이 정한다.
 */

export const SOLAPI_SEND_URL = "https://api.solapi.com/messages/v4/send";
const SALT_BYTES = 16;

export interface SolapiCredentials {
	apiKey: string;
	apiSecret: string;
}

export interface SolapiMessage {
	from: string;
	text: string;
	to: string;
}

export interface SolapiClientDeps {
	fetch?: typeof fetch;
	now?: () => Date;
}

export interface SolapiSendOptions {
	/** 부르는 쪽 시간 제한·취소 (예: `AbortSignal.timeout(ms)`) */
	signal?: AbortSignal;
}

export interface SolapiClient {
	send: (
		message: SolapiMessage,
		options?: SolapiSendOptions,
	) => Promise<Response>;
}

/** 발송 성공(2xx) 응답에서 기록용 식별자만 꺼낸다 */
const SendResponseSchema = z.object({
	messageId: z.string().optional(),
	groupId: z.string().optional(),
});

function randomSalt(): string {
	return bytesToHex(crypto.getRandomValues(new Uint8Array(SALT_BYTES)));
}

export function createSolapiClient(
	credentials: SolapiCredentials,
	deps: SolapiClientDeps = {},
): SolapiClient {
	const fetchImpl = deps.fetch ?? fetch;
	const now = deps.now ?? (() => new Date());
	let keyPromise: Promise<CryptoKey> | null = null;
	async function authorization(): Promise<string> {
		keyPromise ??= importHmacKey(credentials.apiSecret);
		const date = now().toISOString();
		const salt = randomSalt();
		const signature = await hmacHex(await keyPromise, date + salt);
		return `HMAC-SHA256 apiKey=${credentials.apiKey}, date=${date}, salt=${salt}, signature=${signature}`;
	}
	return {
		async send(message, options = {}) {
			return await fetchImpl(SOLAPI_SEND_URL, {
				method: "POST",
				signal: options.signal,
				headers: {
					authorization: await authorization(),
					"content-type": "application/json",
				},
				body: JSON.stringify({ message }),
			});
		},
	};
}

/**
 * 발송 성공 응답의 식별자. 이미 발송된 뒤라 형식이 예상과 달라도 실패로 보지 않는다
 * (실패로 보면 재시도가 중복 발송을 만든다).
 */
export function messageIdOf(json: unknown): string {
	const parsed = SendResponseSchema.safeParse(json);
	const body = parsed.success ? parsed.data : {};
	return body.messageId ?? body.groupId ?? "";
}
