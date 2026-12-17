import { bytesToBase64Url, utf8 } from "@jwc/common/encoding";

import { decodeAuthSecret, decodeP256PublicKey } from "./subscription";
import type { PushSubscriptionKeys, WebPushSubscription } from "./subscription";

/**
 * Web Crypto 기반 Web Push(RFC 8292 VAPID + RFC 8291 / RFC 8188 aes128gcm) 암호화·서명 모듈.
 */

const P256_COORDINATE_BYTES = 32;
const SALT_BYTES = 16;
const RECORD_HEADER_BYTES = SALT_BYTES + 4 + 1 + 65;
const CEK_BITS = 128;
const NONCE_BITS = 96;
const IKM_BITS = 256;
const RECORD_SIZE = 4096;
const GCM_TAG_BYTES = 16;
const MAX_PLAINTEXT_BYTES = RECORD_SIZE - GCM_TAG_BYTES - 1;
const FINAL_RECORD_DELIMITER = 0x02;
const DEFAULT_TTL_SECONDS = 86_400;
const VAPID_EXPIRY_SECONDS = 12 * 3600;

const INFO_WEBPUSH = utf8("WebPush: info\0");
const INFO_CEK = utf8("Content-Encoding: aes128gcm\0");
const INFO_NONCE = utf8("Content-Encoding: nonce\0");
const JWT_HEADER_B64 = bytesToBase64Url(
	utf8(JSON.stringify({ alg: "ES256", typ: "JWT" })),
);

export interface VapidConfig {
	privateKey: string;
	publicKey: string;
	subject: string;
}

export interface WebPushRequest {
	body: Uint8Array<ArrayBuffer>;
	headers: Record<string, string>;
	url: string;
}

export interface WebPushRequestOptions {
	nowMs?: number;
	ttlSeconds?: number;
	vapidKey?: CryptoKey;
}

/** VAPID P-256 개인 키를 서명용 CryptoKey로 가져온다 */
export function importVapidKey(vapid: VapidConfig): Promise<CryptoKey> {
	const pub = decodeP256PublicKey(vapid.publicKey);
	const x = bytesToBase64Url(pub.subarray(1, 1 + P256_COORDINATE_BYTES));
	const y = bytesToBase64Url(pub.subarray(1 + P256_COORDINATE_BYTES));
	return crypto.subtle.importKey(
		"jwk",
		{ crv: "P-256", d: vapid.privateKey, kty: "EC", x, y },
		{ name: "ECDSA", namedCurve: "P-256" },
		false,
		["sign"],
	);
}

async function buildVapidHeader(
	endpoint: string,
	vapid: VapidConfig,
	nowMs: number,
	preloadedKey?: CryptoKey,
): Promise<string> {
	const aud = new URL(endpoint).origin;
	const exp = Math.floor(nowMs / 1000) + VAPID_EXPIRY_SECONDS;
	const claimsB64 = bytesToBase64Url(
		utf8(JSON.stringify({ aud, exp, sub: vapid.subject })),
	);
	const signingInput = `${JWT_HEADER_B64}.${claimsB64}`;
	const key = preloadedKey ?? (await importVapidKey(vapid));
	const signature = new Uint8Array(
		await crypto.subtle.sign(
			{ hash: "SHA-256", name: "ECDSA" },
			key,
			utf8(signingInput),
		),
	);
	return `vapid t=${signingInput}.${bytesToBase64Url(signature)}, k=${vapid.publicKey}`;
}

async function deriveBitsHkdf(
	secret: Uint8Array<ArrayBuffer>,
	salt: Uint8Array<ArrayBuffer>,
	info: Uint8Array<ArrayBuffer>,
	bits: number,
): Promise<Uint8Array<ArrayBuffer>> {
	const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, [
		"deriveBits",
	]);
	const derived = await crypto.subtle.deriveBits(
		{ hash: "SHA-256", info, name: "HKDF", salt },
		key,
		bits,
	);
	return new Uint8Array(derived);
}

function buildWebPushInfo(
	uaPublic: Uint8Array<ArrayBuffer>,
	asPublic: Uint8Array<ArrayBuffer>,
): Uint8Array<ArrayBuffer> {
	const out = new Uint8Array(
		INFO_WEBPUSH.byteLength + uaPublic.byteLength + asPublic.byteLength,
	);
	out.set(INFO_WEBPUSH, 0);
	out.set(uaPublic, INFO_WEBPUSH.byteLength);
	out.set(asPublic, INFO_WEBPUSH.byteLength + uaPublic.byteLength);
	return out;
}

async function deriveSharedIkm(
	uaPublic: Uint8Array<ArrayBuffer>,
	authSecret: Uint8Array<ArrayBuffer>,
): Promise<{
	asPublic: Uint8Array<ArrayBuffer>;
	ikm: Uint8Array<ArrayBuffer>;
}> {
	const ephemeral = await crypto.subtle.generateKey(
		{ name: "ECDH", namedCurve: "P-256" },
		true,
		["deriveBits"],
	);
	const asPublic = new Uint8Array(
		await crypto.subtle.exportKey("raw", ephemeral.publicKey),
	);
	const uaKey = await crypto.subtle.importKey(
		"raw",
		uaPublic,
		{ name: "ECDH", namedCurve: "P-256" },
		false,
		[],
	);
	const ecdhSecret = new Uint8Array(
		await crypto.subtle.deriveBits(
			{ name: "ECDH", public: uaKey },
			ephemeral.privateKey,
			IKM_BITS,
		),
	);
	const ikm = await deriveBitsHkdf(
		ecdhSecret,
		authSecret,
		buildWebPushInfo(uaPublic, asPublic),
		IKM_BITS,
	);
	return { asPublic, ikm };
}

function packAes128GcmBody(
	salt: Uint8Array<ArrayBuffer>,
	asPublic: Uint8Array<ArrayBuffer>,
	ciphertext: Uint8Array<ArrayBuffer>,
): Uint8Array<ArrayBuffer> {
	const body = new Uint8Array(RECORD_HEADER_BYTES + ciphertext.byteLength);
	body.set(salt, 0);
	new DataView(body.buffer).setUint32(SALT_BYTES, RECORD_SIZE, false);
	body[SALT_BYTES + 4] = asPublic.byteLength;
	body.set(asPublic, SALT_BYTES + 5);
	body.set(ciphertext, RECORD_HEADER_BYTES);
	return body;
}

/** RFC 8291 + RFC 8188 aes128gcm 암호화 본문을 단일 버퍼로 조립한다 */
export async function encryptWebPushPayload(
	plaintext: Uint8Array<ArrayBuffer>,
	keys: PushSubscriptionKeys,
): Promise<Uint8Array<ArrayBuffer>> {
	if (plaintext.byteLength > MAX_PLAINTEXT_BYTES) {
		throw new RangeError(
			`웹푸시 페이로드는 ${MAX_PLAINTEXT_BYTES}바이트를 넘길 수 없습니다`,
		);
	}
	const uaPublic = decodeP256PublicKey(keys.p256dh);
	const authSecret = decodeAuthSecret(keys.auth);
	const { asPublic, ikm } = await deriveSharedIkm(uaPublic, authSecret);
	const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
	const [cekBytes, nonce] = await Promise.all([
		deriveBitsHkdf(ikm, salt, INFO_CEK, CEK_BITS),
		deriveBitsHkdf(ikm, salt, INFO_NONCE, NONCE_BITS),
	]);
	const cek = await crypto.subtle.importKey("raw", cekBytes, "AES-GCM", false, [
		"encrypt",
	]);
	const padded = new Uint8Array(plaintext.byteLength + 1);
	padded.set(plaintext, 0);
	padded[plaintext.byteLength] = FINAL_RECORD_DELIMITER;
	const ciphertext = new Uint8Array(
		await crypto.subtle.encrypt({ iv: nonce, name: "AES-GCM" }, cek, padded),
	);
	return packAes128GcmBody(salt, asPublic, ciphertext);
}

/** 푸시 서비스로 전송할 HTTP POST 요청(URL·헤더·암호화 본문)을 조립한다 */
export async function buildWebPushRequest(
	subscription: WebPushSubscription,
	payload: unknown,
	vapid: VapidConfig,
	options: WebPushRequestOptions = {},
): Promise<WebPushRequest> {
	const nowMs = options.nowMs ?? Date.now();
	const ttl = options.ttlSeconds ?? DEFAULT_TTL_SECONDS;
	const [authorization, body] = await Promise.all([
		buildVapidHeader(subscription.endpoint, vapid, nowMs, options.vapidKey),
		encryptWebPushPayload(utf8(JSON.stringify(payload)), subscription.keys),
	]);
	return {
		url: subscription.endpoint,
		headers: {
			Authorization: authorization,
			"Content-Encoding": "aes128gcm",
			"Content-Type": "application/octet-stream",
			TTL: String(ttl),
			Urgency: "normal",
		},
		body,
	};
}
