import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { track } from "../../../platform/analytics/client";
import {
	subscribeDevicePushFn,
	unsubscribeDevicePushFn,
} from "../functions/public";
import { devicePushStatusQueryOptions, pushQueryKeys } from "../queries";
import {
	detectDevicePushCapability,
	getOrCreateDeviceId,
	subscribeBrowserPush,
	unsubscribeBrowserPush,
} from "./device-push";
import type { DevicePushCapability } from "./device-push";
import {
	setDevicePushPreference,
	useDevicePushPreference,
} from "./device-push-preference";

export type PushVisualState = "active" | "standby" | "idle";

function hasRemainingSubscriptions(
	results: readonly { data?: { remainingForDevice: number }; ok: boolean }[],
): boolean {
	for (const item of results) {
		if (item.ok && item.data?.remainingForDevice === 0) {
			return false;
		}
	}
	return true;
}

interface SubscribeTargetsArgs {
	deviceId: string;
	onDenied: () => void;
	onError: (message: string | null) => void;
	targetSubmissionIds: readonly string[];
	vapidPublicKey: string;
}

function handleBrowserPushFailure(
	reason: "denied" | "dismissed" | "failed",
	onDenied: () => void,
	onError: (message: string | null) => void,
): void {
	track("push_subscription_changed", {
		action: "subscribe",
		capability: reason,
		ok: false,
	});
	if (reason === "denied") {
		onDenied();
	} else if (reason === "failed") {
		onError("브라우저 푸시 등록에 실패했습니다. 잠시 후 다시 시도해 주세요.");
	}
}

async function runSubscribeTargets(
	args: SubscribeTargetsArgs,
	invalidate: () => Promise<void>,
): Promise<void> {
	args.onError(null);
	const browser = await subscribeBrowserPush(args.vapidPublicKey);
	if (!browser.ok) {
		handleBrowserPushFailure(browser.reason, args.onDenied, args.onError);
		return;
	}
	setDevicePushPreference(true);
	if (args.targetSubmissionIds.length === 0) {
		track("push_subscription_changed", {
			action: "subscribe",
			capability: "ready",
			ok: true,
		});
		return;
	}
	const results = await Promise.all(
		args.targetSubmissionIds.map((submissionId) =>
			subscribeDevicePushFn({
				data: {
					deviceId: args.deviceId,
					submissionId,
					subscription: browser.subscription,
				},
			}),
		),
	);
	const [primary] = results;
	track("push_subscription_changed", {
		action: "subscribe",
		capability: "ready",
		ok: !primary || primary.ok,
	});
	if (primary && !primary.ok) {
		args.onError(primary.message);
	}
	await invalidate();
}

function useSubscribeTargets(args: SubscribeTargetsArgs) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: () =>
			runSubscribeTargets(args, () =>
				queryClient.invalidateQueries({ queryKey: pushQueryKeys.all }),
			),
	});
}

function useUnsubscribeTargets(args: {
	deviceId: string;
	onError: (message: string | null) => void;
	targetSubmissionIds: readonly string[];
}) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async () => {
			args.onError(null);
			setDevicePushPreference(false);
			if (args.targetSubmissionIds.length === 0) {
				await unsubscribeBrowserPush();
				track("push_subscription_changed", {
					action: "unsubscribe",
					capability: "ready",
					ok: true,
				});
				return;
			}
			const results = await Promise.all(
				args.targetSubmissionIds.map((submissionId) =>
					unsubscribeDevicePushFn({
						data: { deviceId: args.deviceId, submissionId },
					}),
				),
			);
			const [primary] = results;
			if (primary && !primary.ok) {
				track("push_subscription_changed", {
					action: "unsubscribe",
					capability: "ready",
					ok: false,
				});
				args.onError(primary.message);
				return;
			}
			track("push_subscription_changed", {
				action: "unsubscribe",
				capability: "ready",
				ok: true,
			});
			if (!hasRemainingSubscriptions(results)) {
				await unsubscribeBrowserPush();
			}
			await queryClient.invalidateQueries({ queryKey: pushQueryKeys.all });
		},
	});
}

function isBrowserNotificationGranted(): boolean {
	return (
		typeof Notification !== "undefined" && Notification.permission === "granted"
	);
}

function resolveVisualState(args: {
	hasPrimary: boolean;
	preferred: boolean;
	serverSubscribed: boolean;
}): PushVisualState {
	if (!isBrowserNotificationGranted()) {
		return "idle";
	}
	if (args.hasPrimary) {
		return args.serverSubscribed ? "active" : "idle";
	}
	return args.preferred ? "standby" : "idle";
}

export function useDevicePushSectionState(
	targetSubmissionIds: readonly string[],
	vapidPublicKey: string,
) {
	const deviceId = getOrCreateDeviceId();
	const preferred = useDevicePushPreference();
	const [primarySubmissionId = null] = targetSubmissionIds;
	const [capability, setCapability] = useState<DevicePushCapability>(
		detectDevicePushCapability,
	);
	const [error, setError] = useState<string | null>(null);
	const shouldQuery = capability === "ready" && primarySubmissionId !== null;
	const statusQuery = useQuery({
		...devicePushStatusQueryOptions(primarySubmissionId ?? "", deviceId),
		enabled: shouldQuery,
	});
	const serverSubscribed =
		statusQuery.data?.ok === true && statusQuery.data.data.subscribed;
	const visualState = resolveVisualState({
		hasPrimary: primarySubmissionId !== null,
		preferred,
		serverSubscribed,
	});
	const subscribe = useSubscribeTargets({
		deviceId,
		onDenied: () => setCapability("denied"),
		onError: setError,
		targetSubmissionIds,
		vapidPublicKey,
	});
	const unsubscribe = useUnsubscribeTargets({
		deviceId,
		onError: setError,
		targetSubmissionIds,
	});
	const pending =
		subscribe.isPending ||
		unsubscribe.isPending ||
		(shouldQuery && statusQuery.isPending);
	return {
		capability,
		error,
		handleSubscribe: () => subscribe.mutate(),
		handleUnsubscribe: () => unsubscribe.mutate(),
		pending,
		visualState,
	};
}
