import { Callout } from "@jwc/ui-patterns/components/callout";
import { Button } from "@jwc/ui/components/button";
import { cn } from "@jwc/ui/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, BellOff, BellRing, Loader2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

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

interface DevicePushCardProps {
	className?: string;
	includePaymentNotice?: boolean;
	submissionId: string;
	vapidPublicKey: string | null;
}

const subscribeHydration = () => () => {
	// 클라이언트 하이드레이션 여부만 판별하므로 구독 대상이 없다
};

function useHydrated(): boolean {
	return useSyncExternalStore(
		subscribeHydration,
		() => true,
		() => false,
	);
}

function useSubscribeMutation(args: {
	deviceId: string;
	onDenied: () => void;
	onError: (message: string | null) => void;
	submissionId: string;
	vapidPublicKey: string;
}) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async () => {
			args.onError(null);
			const browser = await subscribeBrowserPush(args.vapidPublicKey);
			if (!browser.ok) {
				if (browser.reason === "denied") {
					args.onDenied();
				} else if (browser.reason === "failed") {
					args.onError(
						"브라우저 푸시 등록에 실패했습니다. 잠시 후 다시 시도해 주세요.",
					);
				}
				return;
			}
			const result = await subscribeDevicePushFn({
				data: {
					deviceId: args.deviceId,
					submissionId: args.submissionId,
					subscription: browser.subscription,
				},
			});
			if (!result.ok) {
				args.onError(result.message);
				return;
			}
			await queryClient.invalidateQueries({
				queryKey: pushQueryKeys.deviceStatus(args.submissionId, args.deviceId),
			});
		},
	});
}

function useUnsubscribeMutation(args: {
	deviceId: string;
	onError: (message: string | null) => void;
	submissionId: string;
}) {
	const queryClient = useQueryClient();
	return useMutation({
		mutationFn: async () => {
			args.onError(null);
			const result = await unsubscribeDevicePushFn({
				data: { deviceId: args.deviceId, submissionId: args.submissionId },
			});
			if (!result.ok) {
				args.onError(result.message);
				return;
			}
			if (result.data.remainingForDevice === 0) {
				await unsubscribeBrowserPush();
			}
			await queryClient.invalidateQueries({
				queryKey: pushQueryKeys.deviceStatus(args.submissionId, args.deviceId),
			});
		},
	});
}

function UnsupportedNotice({
	capability,
}: {
	capability: Exclude<DevicePushCapability, "ready">;
}) {
	if (capability === "ios_install_required") {
		return (
			<Callout title="아이폰에서 알림 받기" tone="info">
				<p>
					Safari 하단 공유 버튼 →{" "}
					<strong className="font-semibold">홈 화면에 추가</strong>로 앱을
					설치한 뒤 열면 이 기기로 알림을 받을 수 있습니다.
				</p>
			</Callout>
		);
	}
	if (capability === "denied") {
		return (
			<Callout title="알림 권한이 차단되어 있습니다" tone="warning">
				<p>
					브라우저 사이트 설정에서 알림 권한을 허용한 뒤 새로고침하면 다시 켤 수
					있습니다.
				</p>
			</Callout>
		);
	}
	return (
		<p className="text-muted-foreground type-label2">
			현재 브라우저에서는 웹 알림을 지원하지 않습니다. Chrome이나 Safari에서
			열면 이 기기로 알림을 받을 수 있습니다.
		</p>
	);
}

function PushToggleButton({
	onSubscribe,
	onUnsubscribe,
	pending,
	subscribed,
}: {
	onSubscribe: () => void;
	onUnsubscribe: () => void;
	pending: boolean;
	subscribed: boolean;
}) {
	let icon = <Bell aria-hidden className="h-4 w-4" />;
	if (pending) {
		icon = <Loader2 aria-hidden className="h-4 w-4 animate-spin" />;
	} else if (subscribed) {
		icon = <BellOff aria-hidden className="h-4 w-4" />;
	}
	return (
		<Button
			disabled={pending}
			onClick={subscribed ? onUnsubscribe : onSubscribe}
			size="sm"
			variant={subscribed ? "outline" : "default"}
		>
			{icon}
			{subscribed ? "알림 끄기" : "알림 켜기"}
		</Button>
	);
}

const SUMMARY_COPY = {
	payment: {
		active: "입금 확인과 중요 안내가 등록되면 이 기기로 바로 알려드립니다.",
		idle: "로그인 없이 이 기기에서 입금 확인과 행사 안내를 웹 알림으로 받을 수 있습니다.",
	},
	general: {
		active: "중요한 행사 안내가 등록되면 이 기기로 바로 알려드립니다.",
		idle: "로그인 없이 이 기기에서 행사 안내와 중요 알림을 웹 알림으로 받을 수 있습니다.",
	},
} as const;

function DevicePushSummary({
	includePaymentNotice,
	subscribed,
}: {
	includePaymentNotice: boolean;
	subscribed: boolean;
}) {
	const Icon = subscribed ? BellRing : Bell;
	const group = includePaymentNotice
		? SUMMARY_COPY.payment
		: SUMMARY_COPY.general;
	const detail = subscribed ? group.active : group.idle;
	return (
		<div className="flex min-w-0 flex-1 items-start gap-2.5">
			<Icon
				aria-hidden
				className={cn(
					"mt-0.5 size-4 shrink-0",
					subscribed ? "text-primary" : "text-muted-foreground",
				)}
			/>
			<div className="min-w-0 space-y-0.5">
				<h2 className="type-body2 font-semibold">
					{subscribed
						? "이 기기에서 알림을 받고 있습니다"
						: "이 기기로 알림 받기"}
				</h2>
				<p className="text-muted-foreground type-label2">{detail}</p>
			</div>
		</div>
	);
}

interface DevicePushCardInnerProps {
	className?: string;
	includePaymentNotice: boolean;
	submissionId: string;
	vapidPublicKey: string;
}

function useDevicePushCardState(submissionId: string, vapidPublicKey: string) {
	const deviceId = getOrCreateDeviceId();
	const [capability, setCapability] = useState<DevicePushCapability>(
		detectDevicePushCapability,
	);
	const [error, setError] = useState<string | null>(null);
	const statusQuery = useQuery({
		...devicePushStatusQueryOptions(submissionId, deviceId),
		enabled: capability === "ready",
	});
	const browserGranted =
		typeof Notification !== "undefined" &&
		Notification.permission === "granted";
	const subscribed =
		browserGranted &&
		statusQuery.data?.ok === true &&
		statusQuery.data.data.subscribed;
	const subscribe = useSubscribeMutation({
		deviceId,
		onDenied: () => setCapability("denied"),
		onError: setError,
		submissionId,
		vapidPublicKey,
	});
	const unsubscribe = useUnsubscribeMutation({
		deviceId,
		onError: setError,
		submissionId,
	});
	return {
		capability,
		error,
		handleSubscribe: () => subscribe.mutate(),
		handleUnsubscribe: () => unsubscribe.mutate(),
		pending:
			subscribe.isPending ||
			unsubscribe.isPending ||
			(capability === "ready" && statusQuery.isPending),
		subscribed,
	};
}

function DevicePushCardInner(props: DevicePushCardInnerProps) {
	const { className, includePaymentNotice, submissionId, vapidPublicKey } =
		props;
	const state = useDevicePushCardState(submissionId, vapidPublicKey);

	return (
		<section
			aria-label="기기 알림 설정"
			className={cn(
				"bg-card border-border space-y-3 rounded-2xl border p-4 text-left sm:p-5",
				className,
			)}
		>
			<div className="flex flex-wrap items-center justify-between gap-3">
				<DevicePushSummary
					includePaymentNotice={includePaymentNotice}
					subscribed={state.subscribed}
				/>
				{state.capability === "ready" && (
					<PushToggleButton
						onSubscribe={state.handleSubscribe}
						onUnsubscribe={state.handleUnsubscribe}
						pending={state.pending}
						subscribed={state.subscribed}
					/>
				)}
			</div>
			{state.capability !== "ready" && (
				<UnsupportedNotice capability={state.capability} />
			)}
			{state.error && (
				<Callout role="alert" tone="danger">
					{state.error}
				</Callout>
			)}
		</section>
	);
}

/** 신청 완료·신청 내역 화면에서 신청자 기기를 익명 deviceId로 웹푸시에 구독하는 카드 */
export function DevicePushCard(props: DevicePushCardProps) {
	const hydrated = useHydrated();
	if (!(props.vapidPublicKey && hydrated)) {
		return null;
	}
	return (
		<DevicePushCardInner
			className={props.className}
			includePaymentNotice={props.includePaymentNotice ?? true}
			submissionId={props.submissionId}
			vapidPublicKey={props.vapidPublicKey}
		/>
	);
}
