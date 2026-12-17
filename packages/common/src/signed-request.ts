import { hmacHex } from "./crypto";
import { hexToBytes, utf8 } from "./encoding";

/**
 * 공유 비밀로 서명한 HTTP 요청 (서버 사이 호출용).
 * 서명 = HMAC-SHA256(비밀, 시각 + "\n" + 본문). 시각은 밀리초 숫자 문자열이다.
 * 시각을 서명에 넣고 허용 시간 차이를 두어, 엿본 요청을 오래 뒤에 다시 보내는 것을 막는다.
 */

export const SIGNATURE_HEADER = "x-jwc-signature";
export const TIMESTAMP_HEADER = "x-jwc-timestamp";
export const SIGNATURE_MAX_SKEW_MS = 5 * 60 * 1000;

const TIMESTAMP_RE = /^\d+$/u;
const SIGNATURE_RE = /^[\da-f]{64}$/u;

export interface SignedRequestParts {
	body: string;
	signature: string;
	timestamp: string;
}

function signedMessage(timestamp: string, body: string): string {
	return `${timestamp}\n${body}`;
}

export function signRequestBody(
	key: CryptoKey,
	timestamp: string,
	body: string,
): Promise<string> {
	return hmacHex(key, signedMessage(timestamp, body));
}

/** 서명 헤더 두 개를 만든다 (보내는 쪽) */
export async function signedRequestHeaders(
	key: CryptoKey,
	body: string,
	now: number,
): Promise<Record<string, string>> {
	const timestamp = String(now);
	return {
		[TIMESTAMP_HEADER]: timestamp,
		[SIGNATURE_HEADER]: await signRequestBody(key, timestamp, body),
	};
}

/** 받는 쪽: 시각 형식·허용 시간 차이·서명을 모두 확인한다 */
export async function verifySignedRequest(
	key: CryptoKey,
	parts: SignedRequestParts,
	now: number,
): Promise<boolean> {
	if (!(
		TIMESTAMP_RE.test(parts.timestamp) && SIGNATURE_RE.test(parts.signature)
	)) {
		return false;
	}
	if (Math.abs(now - Number(parts.timestamp)) > SIGNATURE_MAX_SKEW_MS) {
		return false;
	}
	return await crypto.subtle.verify(
		"HMAC",
		key,
		hexToBytes(parts.signature),
		utf8(signedMessage(parts.timestamp, parts.body)),
	);
}
