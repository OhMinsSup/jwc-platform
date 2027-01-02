import {
	browserStore,
	useBrowserStore,
} from "../../../platform/ui/browser-store";
import { subscribeDevicePushFn } from "../functions/public";
import { getOrCreateDeviceId, subscribeBrowserPush } from "./device-push";

const preference = browserStore(
	"jwc-form-device-push-pref",
	(value) => value === true,
	false,
);

/** 이 기기에서 신청자 알림을 미리 켜 두었는지 */
export function isDevicePushPreferred(): boolean {
	return preference.read();
}

export function setDevicePushPreference(enabled: boolean): void {
	preference.write(enabled);
}

export function useDevicePushPreference(): boolean {
	return useBrowserStore(preference);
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
				submissionIds: [submissionId],
				subscription: browser.subscription,
			},
		});
	} catch {
		// 자동 연결 실패가 신청 완료 화면 이동을 막지 않는다
	}
}
