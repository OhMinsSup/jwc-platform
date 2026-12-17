import { base64UrlToBytes } from "@jwc/common/encoding";
import { z } from "zod";

/**
 * Web Push 구독 데이터 계약 및 경계 검증 (엔드포인트 SSRF 차단 + P-256/auth 키 검증).
 */

const MAX_ENDPOINT_LENGTH = 2048;
const P256_PUBLIC_KEY_BYTES = 65;
const P256_UNCOMPRESSED_PREFIX = 0x04;
const AUTH_SECRET_BYTES = 16;
const IPV4_LITERAL = /^(?:\d{1,3}\.){3}\d{1,3}$/u;
const BLOCKED_HOST_SUFFIXES = [".local", ".internal", ".localhost"] as const;

export const WebPushSubscriptionSchema = z.object({
	endpoint: z.string().min(1).max(MAX_ENDPOINT_LENGTH),
	keys: z.object({
		auth: z.string().min(1).max(256),
		p256dh: z.string().min(1).max(256),
	}),
});

export type WebPushSubscription = z.infer<typeof WebPushSubscriptionSchema>;
export type PushSubscriptionKeys = WebPushSubscription["keys"];

export type SubscriptionValidation =
	| { ok: true }
	| { ok: false; reason: "endpoint" | "keys" };

function isBlockedHost(hostname: string): boolean {
	const host = hostname.toLowerCase().replace(/\.+$/u, "");
	if (
		host === "" ||
		host === "localhost" ||
		host.includes(":") ||
		IPV4_LITERAL.test(host) ||
		!host.includes(".")
	) {
		return true;
	}
	return BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

export function isAllowedPushEndpoint(rawUrl: string): boolean {
	if (rawUrl.length === 0 || rawUrl.length > MAX_ENDPOINT_LENGTH) {
		return false;
	}
	let parsed: URL;
	try {
		parsed = new URL(rawUrl);
	} catch {
		return false;
	}
	if (
		parsed.protocol !== "https:" ||
		parsed.username !== "" ||
		parsed.password !== "" ||
		(parsed.port !== "" && parsed.port !== "443")
	) {
		return false;
	}
	return !isBlockedHost(parsed.hostname);
}

export function decodeP256PublicKey(
	publicKey: string,
): Uint8Array<ArrayBuffer> {
	const bytes = base64UrlToBytes(publicKey);
	if (
		bytes.byteLength !== P256_PUBLIC_KEY_BYTES ||
		bytes[0] !== P256_UNCOMPRESSED_PREFIX
	) {
		throw new Error("올바른 P-256 비압축 공개 키(65바이트)가 아닙니다");
	}
	return bytes;
}

export function decodeAuthSecret(auth: string): Uint8Array<ArrayBuffer> {
	const bytes = base64UrlToBytes(auth);
	if (bytes.byteLength !== AUTH_SECRET_BYTES) {
		throw new Error("올바른 웹푸시 auth 키(16바이트)가 아닙니다");
	}
	return bytes;
}

export function isValidPushKeys(keys: PushSubscriptionKeys): boolean {
	try {
		decodeP256PublicKey(keys.p256dh);
		decodeAuthSecret(keys.auth);
		return true;
	} catch {
		return false;
	}
}

export function validatePushSubscription(
	subscription: WebPushSubscription,
): SubscriptionValidation {
	if (!isAllowedPushEndpoint(subscription.endpoint)) {
		return { ok: false, reason: "endpoint" };
	}
	if (!isValidPushKeys(subscription.keys)) {
		return { ok: false, reason: "keys" };
	}
	return { ok: true };
}
