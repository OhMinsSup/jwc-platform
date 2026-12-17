import { base64UrlToBytes, randomId } from "@jwc/common/encoding";
import type { WebPushSubscription } from "@jwc/web-push/subscription";

/**
 * 브라우저 웹푸시 기능 감지·익명 기기 ID·Service Worker 구독 헬퍼.
 * 별도 로그인 없이 localStorage의 익명 deviceId + 브라우저 PushSubscription만으로 동작한다.
 */

const DEVICE_ID_STORAGE_KEY = "jwc-form-device-id";
const SERVICE_WORKER_PATH = "/sw.js";
const IOS_UA_PATTERN = /iPad|iPhone|iPod/u;

export type DevicePushCapability =
	| "ready"
	| "denied"
	| "ios_install_required"
	| "unsupported";

export type BrowserSubscribeResult =
	| { ok: true; subscription: WebPushSubscription }
	| { ok: false; reason: "denied" | "dismissed" | "failed" };

function isIosStandalone(): boolean {
	const matchStandalone =
		typeof window.matchMedia === "function" &&
		window.matchMedia("(display-mode: standalone)").matches;
	const nav = navigator as Navigator & { standalone?: boolean };
	return matchStandalone || nav.standalone === true;
}

function isIosBrowser(): boolean {
	const ua = navigator.userAgent;
	const isTouchMac =
		navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
	return IOS_UA_PATTERN.test(ua) || isTouchMac;
}

export function detectDevicePushCapability(): DevicePushCapability {
	if (typeof window === "undefined") {
		return "unsupported";
	}
	if (isIosBrowser() && !isIosStandalone()) {
		return "ios_install_required";
	}
	if (!(
		"serviceWorker" in navigator &&
		"PushManager" in window &&
		"Notification" in window
	)) {
		return "unsupported";
	}
	if (Notification.permission === "denied") {
		return "denied";
	}
	return "ready";
}

let fallbackDeviceId: string | null = null;

export function getOrCreateDeviceId(): string {
	try {
		const existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
		if (existing && existing.length >= 8) {
			return existing;
		}
		const created = randomId();
		localStorage.setItem(DEVICE_ID_STORAGE_KEY, created);
		return created;
	} catch {
		fallbackDeviceId ??= randomId();
		return fallbackDeviceId;
	}
}

function extractSubscription(
	raw: PushSubscription,
): WebPushSubscription | null {
	const json = raw.toJSON();
	const endpoint = json.endpoint ?? raw.endpoint;
	const p256dh = json.keys?.p256dh;
	const auth = json.keys?.auth;
	if (!(endpoint && p256dh && auth)) {
		return null;
	}
	return { endpoint, keys: { auth, p256dh } };
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
	if (a.byteLength !== b.byteLength) {
		return false;
	}
	for (let i = 0; i < a.byteLength; i += 1) {
		if (a[i] !== b[i]) {
			return false;
		}
	}
	return true;
}

function matchesServerKey(
	subscription: PushSubscription,
	expectedKey: Uint8Array,
): boolean {
	const existingKey = subscription.options?.applicationServerKey;
	if (!existingKey) {
		return true;
	}
	return bytesEqual(new Uint8Array(existingKey), expectedKey);
}

export async function subscribeBrowserPush(
	vapidPublicKey: string,
): Promise<BrowserSubscribeResult> {
	const permission = await Notification.requestPermission();
	if (permission === "denied") {
		return { ok: false, reason: "denied" };
	}
	if (permission !== "granted") {
		return { ok: false, reason: "dismissed" };
	}
	try {
		await navigator.serviceWorker.register(SERVICE_WORKER_PATH);
		const registration = await navigator.serviceWorker.ready;
		const expectedKey = base64UrlToBytes(vapidPublicKey);
		let existing = await registration.pushManager.getSubscription();
		if (existing && !matchesServerKey(existing, expectedKey)) {
			await existing.unsubscribe();
			existing = null;
		}
		const active =
			existing ??
			(await registration.pushManager.subscribe({
				applicationServerKey: expectedKey,
				userVisibleOnly: true,
			}));
		const parsed = extractSubscription(active);
		return parsed
			? { ok: true, subscription: parsed }
			: { ok: false, reason: "failed" };
	} catch {
		return { ok: false, reason: "failed" };
	}
}

export async function unsubscribeBrowserPush(): Promise<void> {
	try {
		const registration =
			await navigator.serviceWorker.getRegistration(SERVICE_WORKER_PATH);
		const active = await registration?.pushManager.getSubscription();
		await active?.unsubscribe();
	} catch {
		// 브라우저 구독 해제가 실패해도 서버 구독 삭제는 이미 처리되었으므로 무시한다
	}
}
