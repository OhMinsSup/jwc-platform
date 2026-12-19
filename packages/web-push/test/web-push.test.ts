import { base64UrlToBytes, bytesToBase64Url, utf8 } from "@jwc/common/encoding";
import { recordingFetch, rejectionOf } from "@jwc/common/testing";
import { describe, expect, it } from "vite-plus/test";

import { buildWebPushRequest, encryptWebPushPayload } from "../src/crypto";
import { createWebPushSender, PushSendError } from "../src/sender";
import {
	isAllowedPushEndpoint,
	validatePushSubscription,
	verifyPushSubscription,
} from "../src/subscription";

async function generateVapidPair() {
	const pair = await crypto.subtle.generateKey(
		{ name: "ECDSA", namedCurve: "P-256" },
		true,
		["sign", "verify"],
	);
	const publicRaw = new Uint8Array(
		await crypto.subtle.exportKey("raw", pair.publicKey),
	);
	const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
	return {
		publicKey: bytesToBase64Url(publicRaw),
		privateKey: jwk.d ?? "",
		verifyKey: pair.publicKey,
	};
}

async function generateSubscriberPair() {
	const pair = await crypto.subtle.generateKey(
		{ name: "ECDH", namedCurve: "P-256" },
		true,
		["deriveBits"],
	);
	const p256dhBytes = new Uint8Array(
		await crypto.subtle.exportKey("raw", pair.publicKey),
	);
	const authBytes = crypto.getRandomValues(new Uint8Array(16));
	return {
		authBytes,
		p256dhBytes,
		privateKey: pair.privateKey,
		keys: {
			auth: bytesToBase64Url(authBytes),
			p256dh: bytesToBase64Url(p256dhBytes),
		},
	};
}

async function hkdfBits(
	secret: Uint8Array<ArrayBuffer>,
	salt: Uint8Array<ArrayBuffer>,
	info: Uint8Array<ArrayBuffer>,
	bits: number,
): Promise<Uint8Array<ArrayBuffer>> {
	const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, [
		"deriveBits",
	]);
	return new Uint8Array(
		await crypto.subtle.deriveBits(
			{ hash: "SHA-256", info, name: "HKDF", salt },
			key,
			bits,
		),
	);
}

async function decryptAes128Gcm(
	body: Uint8Array<ArrayBuffer>,
	subscriber: Awaited<ReturnType<typeof generateSubscriberPair>>,
): Promise<string> {
	const salt = body.slice(0, 16);
	const keyLen = body[20] ?? 0;
	const asPublic = body.slice(21, 21 + keyLen);
	const ciphertext = body.slice(21 + keyLen);
	const asKey = await crypto.subtle.importKey(
		"raw",
		asPublic,
		{ name: "ECDH", namedCurve: "P-256" },
		false,
		[],
	);
	const ecdh = new Uint8Array(
		await crypto.subtle.deriveBits(
			{ name: "ECDH", public: asKey },
			subscriber.privateKey,
			256,
		),
	);
	const infoPrefix = utf8("WebPush: info\0");
	const info = new Uint8Array(
		infoPrefix.length + subscriber.p256dhBytes.length + asPublic.length,
	);
	info.set(infoPrefix, 0);
	info.set(subscriber.p256dhBytes, infoPrefix.length);
	info.set(asPublic, infoPrefix.length + subscriber.p256dhBytes.length);
	const ikm = await hkdfBits(ecdh, subscriber.authBytes, info, 256);
	const cekBytes = await hkdfBits(
		ikm,
		salt,
		utf8("Content-Encoding: aes128gcm\0"),
		128,
	);
	const nonce = await hkdfBits(
		ikm,
		salt,
		utf8("Content-Encoding: nonce\0"),
		96,
	);
	const cek = await crypto.subtle.importKey("raw", cekBytes, "AES-GCM", false, [
		"decrypt",
	]);
	const padded = new Uint8Array(
		await crypto.subtle.decrypt(
			{ iv: nonce, name: "AES-GCM" },
			cek,
			ciphertext,
		),
	);
	return new TextDecoder().decode(padded.subarray(0, -1));
}

describe("@jwc/web-push 암호화·검증·발송 계약", () => {
	it("VAPID ES256 서명과 aes128gcm 본문 암호화를 왕복 검증한다", async () => {
		const vapid = await generateVapidPair();
		const subscriber = await generateSubscriberPair();
		const payload = {
			title: "2026 수련회",
			body: "입금이 확인되었습니다",
			url: "/r/sub-1",
		};
		const req = await buildWebPushRequest(
			{
				endpoint: "https://fcm.googleapis.com/fcm/send/device-token",
				keys: subscriber.keys,
			},
			payload,
			{
				privateKey: vapid.privateKey,
				publicKey: vapid.publicKey,
				subject: "https://veloss-todo.uk",
			},
			{ nowMs: 1_700_000_000_000 },
		);

		const match = /^vapid t=(?<jwt>[^,]+), k=(?<key>.+)$/u.exec(
			req.headers.Authorization ?? "",
		);
		const [header = "", claims = "", sig = ""] = (
			match?.groups?.jwt ?? ""
		).split(".");
		const verified = await crypto.subtle.verify(
			{ hash: "SHA-256", name: "ECDSA" },
			vapid.verifyKey,
			base64UrlToBytes(sig),
			utf8(`${header}.${claims}`),
		);
		const decrypted = await decryptAes128Gcm(req.body, subscriber);

		expect(match?.groups?.key).toBe(vapid.publicKey);
		expect(verified).toBe(true);
		expect(
			JSON.parse(new TextDecoder().decode(base64UrlToBytes(claims))),
		).toMatchObject({
			aud: "https://fcm.googleapis.com",
			sub: "https://veloss-todo.uk",
		});
		expect(req.headers["Content-Encoding"]).toBe("aes128gcm");
		expect(JSON.parse(decrypted)).toStrictEqual(payload);
	});

	it("구독 엔드포인트(SSRF)와 P-256/auth 키를 함께 검증한다", async () => {
		const subscriber = await generateSubscriberPair();
		expect(
			validatePushSubscription({
				endpoint: "https://web.push.apple.com/Qxyz",
				keys: subscriber.keys,
			}),
		).toStrictEqual({ ok: true });
		expect(
			validatePushSubscription({
				endpoint: "http://fcm.googleapis.com/send/a",
				keys: subscriber.keys,
			}),
		).toStrictEqual({ ok: false, reason: "endpoint" });
		expect(
			[
				"https://127.0.0.1/push",
				"https://localhost./push",
				"https://foo.internal./push",
				"https://push.internal:8443/send",
				"https://evil.example/push",
				"https://fcm.googleapis.com.evil.example/send/a",
			].map(isAllowedPushEndpoint),
		).toStrictEqual([false, false, false, false, false, false]);
		expect(
			[
				"https://fcm.googleapis.com/fcm/send/a",
				"https://web.push.apple.com/Qxyz",
				"https://updates.push.services.mozilla.com/wpush/v2/abc",
				"https://wns2-bl2p.notify.windows.com/w/?token=abc",
			].map(isAllowedPushEndpoint),
		).toStrictEqual([true, true, true, true]);
		expect(
			validatePushSubscription({
				endpoint: "https://fcm.googleapis.com/fcm/send/a",
				keys: { auth: "short", p256dh: subscriber.keys.p256dh },
			}),
		).toStrictEqual({ ok: false, reason: "keys" });
	});

	it("verifyPushSubscription은 P-256 곡선 밖 공개키를 거절한다", async () => {
		const subscriber = await generateSubscriberPair();
		const offCurve = new Uint8Array(65);
		offCurve[0] = 0x04;
		offCurve.fill(0xff, 1);
		await expect(
			verifyPushSubscription({
				endpoint: "https://fcm.googleapis.com/fcm/send/a",
				keys: {
					auth: subscriber.keys.auth,
					p256dh: bytesToBase64Url(offCurve),
				},
			}),
		).resolves.toStrictEqual({ ok: false, reason: "keys" });
		await expect(
			verifyPushSubscription({
				endpoint: "https://fcm.googleapis.com/fcm/send/a",
				keys: subscriber.keys,
			}),
		).resolves.toStrictEqual({ ok: true });
	});

	it("RFC 8188 단일 레코드 상한(4,079바이트)을 초과하는 페이로드는 RangeError를 던진다", async () => {
		const subscriber = await generateSubscriberPair();
		await expect(
			encryptWebPushPayload(new Uint8Array(4080), subscriber.keys),
		).rejects.toBeInstanceOf(RangeError);
	});

	it("HTTP 응답 코드를 sent·gone·재시도 가능 오류·비재시도 오류로 분류한다", async () => {
		const vapid = await generateVapidPair();
		const subscriber = await generateSubscriberPair();
		const recorded = recordingFetch([
			new Response(null, { status: 201 }),
			new Response(null, { status: 410 }),
			new Response("busy", { status: 503 }),
			new Response("bad", { status: 400 }),
			new Response(null, {
				status: 307,
				headers: { location: "https://evil.example/redirect" },
			}),
		]);
		const sender = createWebPushSender(
			{
				privateKey: vapid.privateKey,
				publicKey: vapid.publicKey,
				subject: "https://veloss-todo.uk",
			},
			recorded.impl,
		);
		const subscription = {
			endpoint: "https://fcm.googleapis.com/fcm/send/token",
			keys: subscriber.keys,
		};
		const payload = { body: "확인", title: "수련회", url: "/r/s1" };

		await expect(sender.send(subscription, payload)).resolves.toBe("sent");
		await expect(sender.send(subscription, payload)).resolves.toBe("gone");
		const retryable = await rejectionOf(
			sender.send(subscription, payload),
			PushSendError,
		);
		const rejected = await rejectionOf(
			sender.send(subscription, payload),
			PushSendError,
		);
		const redirected = await rejectionOf(
			sender.send(subscription, payload),
			PushSendError,
		);
		expect([
			retryable.retryable,
			rejected.retryable,
			redirected.retryable,
		]).toStrictEqual([true, false, false]);
		expect(recorded.calls[0]?.init?.redirect).toBe("manual");
	});
});
