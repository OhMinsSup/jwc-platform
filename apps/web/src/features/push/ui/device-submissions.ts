import { useSyncExternalStore } from "react";
import { z } from "zod";

import { subscribeDevicePushFn } from "../functions/public";
import { getOrCreateDeviceId, subscribeBrowserPush } from "./device-push";

const SUBMISSIONS_STORAGE_KEY = "jwc-form-device-submissions";
const PUSH_PREF_STORAGE_KEY = "jwc-form-device-push-pref";
const MAX_RECENT_SUBMISSIONS = 5;

const DeviceSubmissionSchema = z.object({
	formTitle: z.string().min(1).max(120),
	submissionId: z.string().regex(/^[A-Za-z0-9_-]{8,40}$/u),
});

const DeviceSubmissionListSchema = z.array(DeviceSubmissionSchema);

export type DeviceSubmissionRecord = z.infer<typeof DeviceSubmissionSchema>;

const EMPTY_SUBMISSIONS: readonly DeviceSubmissionRecord[] = [];
const listeners = new Set<() => void>();

let cachedRawSubmissions: string | null | undefined;
let cachedSubmissions: readonly DeviceSubmissionRecord[] = EMPTY_SUBMISSIONS;

function emitChange(): void {
	for (const listener of listeners) {
		listener();
	}
}

function subscribeStore(listener: () => void): () => void {
	listeners.add(listener);
	if (typeof window === "undefined") {
		return () => {
			listeners.delete(listener);
		};
	}
	const onStorage = (event: StorageEvent) => {
		if (
			event.key === SUBMISSIONS_STORAGE_KEY ||
			event.key === PUSH_PREF_STORAGE_KEY
		) {
			cachedRawSubmissions = undefined;
			listener();
		}
	};
	window.addEventListener("storage", onStorage);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", onStorage);
	};
}

export function readDeviceSubmissions(): readonly DeviceSubmissionRecord[] {
	if (typeof window === "undefined") {
		return EMPTY_SUBMISSIONS;
	}
	try {
		const raw = localStorage.getItem(SUBMISSIONS_STORAGE_KEY);
		if (raw === cachedRawSubmissions) {
			return cachedSubmissions;
		}
		cachedRawSubmissions = raw;
		if (!raw) {
			cachedSubmissions = EMPTY_SUBMISSIONS;
			return cachedSubmissions;
		}
		const parsed = DeviceSubmissionListSchema.safeParse(JSON.parse(raw));
		cachedSubmissions = parsed.success
			? parsed.data.slice(0, MAX_RECENT_SUBMISSIONS)
			: EMPTY_SUBMISSIONS;
		return cachedSubmissions;
	} catch {
		cachedSubmissions = EMPTY_SUBMISSIONS;
		return EMPTY_SUBMISSIONS;
	}
}

export function recordDeviceSubmission(entry: DeviceSubmissionRecord): void {
	if (typeof window === "undefined") {
		return;
	}
	const checked = DeviceSubmissionSchema.safeParse(entry);
	if (!checked.success) {
		return;
	}
	const current = readDeviceSubmissions();
	const next = [
		checked.data,
		...current.filter(
			(item) => item.submissionId !== checked.data.submissionId,
		),
	].slice(0, MAX_RECENT_SUBMISSIONS);
	try {
		const raw = JSON.stringify(next);
		localStorage.setItem(SUBMISSIONS_STORAGE_KEY, raw);
		cachedRawSubmissions = raw;
		cachedSubmissions = next;
		emitChange();
	} catch {
		// 저장소 쓰기가 막힌 환경(사생활 보호 등)에서는 최근 목록 기록을 건너뛴다
	}
}

export function useDeviceSubmissions(): readonly DeviceSubmissionRecord[] {
	return useSyncExternalStore(
		subscribeStore,
		readDeviceSubmissions,
		() => EMPTY_SUBMISSIONS,
	);
}

export function isDevicePushPreferred(): boolean {
	if (typeof window === "undefined") {
		return false;
	}
	try {
		return localStorage.getItem(PUSH_PREF_STORAGE_KEY) === "on";
	} catch {
		return false;
	}
}

export function setDevicePushPreference(enabled: boolean): void {
	if (typeof window === "undefined") {
		return;
	}
	try {
		localStorage.setItem(PUSH_PREF_STORAGE_KEY, enabled ? "on" : "off");
		emitChange();
	} catch {
		// 저장소 쓰기가 막힌 환경에서는 선호 기록을 건너뛴다
	}
}

export function useDevicePushPreference(): boolean {
	return useSyncExternalStore(
		subscribeStore,
		isDevicePushPreferred,
		() => false,
	);
}

/** 기기 알림을 미리 켜둔 브라우저에서 신청서를 제출하면 새 submissionId에 구독을 자동 연결한다 */
export async function autoBindDevicePush(
	submissionId: string,
	vapidPublicKey: string | null,
): Promise<void> {
	if (
		!(vapidPublicKey && isDevicePushPreferred()) ||
		typeof Notification === "undefined" ||
		Notification.permission !== "granted"
	) {
		return;
	}
	try {
		const browser = await subscribeBrowserPush(vapidPublicKey);
		if (!browser.ok) {
			return;
		}
		await subscribeDevicePushFn({
			data: {
				deviceId: getOrCreateDeviceId(),
				submissionId,
				subscription: browser.subscription,
			},
		});
	} catch {
		// 자동 연결 실패가 신청 완료 화면 이동을 막지 않도록 무시한다
	}
}
