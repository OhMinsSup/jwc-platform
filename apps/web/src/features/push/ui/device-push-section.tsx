import { Callout } from "@jwc/ui-patterns/components/callout";
import { Badge } from "@jwc/ui/components/badge";
import { Button } from "@jwc/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@jwc/ui/components/dialog";
import { Bell, BellOff, BellRing, Loader2 } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { track } from "../../../platform/analytics/client";
import type { DevicePushCapability } from "./device-push";
import { useDevicePushSectionState } from "./use-device-push-state";
import type { PushVisualState } from "./use-device-push-state";

function noopUnsubscribe() {
	// 수화 여부는 마운트 이후 변하지 않는다
}

function subscribeNothing() {
	return noopUnsubscribe;
}

function useHydrated(): boolean {
	return useSyncExternalStore(
		subscribeNothing,
		() => true,
		() => false,
	);
}

interface DevicePushSectionProps {
	includePaymentNotice: boolean;
	targetSubmissionIds: readonly string[];
	vapidPublicKey: string;
}

const STATE_META: Record<
	PushVisualState,
	{
		badge: string;
		general: string;
		heading: string;
		payment: string;
	}
> = {
	active: {
		badge: "켜짐",
		general: "중요한 행사 안내가 등록되면 이 기기로 바로 알려드립니다.",
		heading: "이 기기에서 알림을 받고 있습니다",
		payment: "입금 확인과 중요 안내가 등록되면 이 기기로 바로 알려드립니다.",
	},
	idle: {
		badge: "꺼짐",
		general:
			"로그인 없이 이 기기에서 행사 안내와 중요 알림을 웹 알림으로 받을 수 있습니다.",
		heading: "이 기기로 알림 받기",
		payment:
			"로그인 없이 이 기기에서 입금 확인과 행사 안내를 웹 알림으로 받을 수 있습니다.",
	},
	standby: {
		badge: "대기 중",
		general:
			"알림이 준비되어 있습니다. 신청서를 제출하면 이 기기로 안내를 바로 받아볼 수 있습니다.",
		heading: "이 기기 알림이 켜져 있습니다",
		payment:
			"알림이 준비되어 있습니다. 신청서를 제출하면 입금 확인과 안내를 바로 받아볼 수 있습니다.",
	},
};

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

function TriggerGlyph(props: {
	capability: DevicePushCapability;
	enabled: boolean;
}) {
	if (props.capability === "denied") {
		return <BellOff aria-hidden className="text-muted-foreground size-4" />;
	}
	if (props.enabled) {
		return <BellRing aria-hidden className="text-primary size-4" />;
	}
	return <Bell aria-hidden className="size-4" />;
}

function PushActionGlyph(props: { enabled: boolean; pending: boolean }) {
	if (props.pending) {
		return <Loader2 aria-hidden className="size-4 animate-spin" />;
	}
	return props.enabled ? (
		<BellOff aria-hidden className="size-4" />
	) : (
		<Bell aria-hidden className="size-4" />
	);
}

function PushDialogBody(props: {
	includePaymentNotice: boolean;
	state: ReturnType<typeof useDevicePushSectionState>;
}) {
	const { state } = props;
	const enabled = state.visualState !== "idle";
	const meta = STATE_META[state.visualState];
	return (
		<DialogContent className="sm:max-w-xs">
			<DialogHeader>
				<div className="flex items-center gap-2 pr-6">
					<DialogTitle className="type-body1 font-bold">
						{meta.heading}
					</DialogTitle>
					<Badge
						className="shrink-0 rounded-full"
						variant={enabled ? "default" : "secondary"}
					>
						{meta.badge}
					</Badge>
				</div>
				<DialogDescription className="type-label2 pt-1 leading-relaxed">
					{props.includePaymentNotice ? meta.payment : meta.general}
				</DialogDescription>
			</DialogHeader>
			{state.capability === "ready" ? (
				<Button
					className="w-full rounded-full"
					disabled={state.pending}
					onClick={enabled ? state.handleUnsubscribe : state.handleSubscribe}
					size="default"
					type="button"
					variant={enabled ? "outline" : "default"}
				>
					<PushActionGlyph enabled={enabled} pending={state.pending} />
					{enabled ? "알림 끄기" : "알림 켜기"}
				</Button>
			) : (
				<UnsupportedNotice capability={state.capability} />
			)}
			{state.error && (
				<Callout role="alert" tone="danger">
					{state.error}
				</Callout>
			)}
		</DialogContent>
	);
}

/** 헤더에 배치하는 익명 기기 웹푸시 아이콘 버튼 + 컴팩트 설정 팝업 */
export function DevicePushSection(props: DevicePushSectionProps) {
	const [open, setOpen] = useState(false);
	const hydrated = useHydrated();
	const state = useDevicePushSectionState(
		props.targetSubmissionIds,
		props.vapidPublicKey,
	);
	const visualState: PushVisualState = hydrated ? state.visualState : "idle";
	const capability: DevicePushCapability = hydrated
		? state.capability
		: "unsupported";
	const enabled = visualState !== "idle";
	const meta = STATE_META[visualState];
	return (
		<>
			<Button
				aria-haspopup="dialog"
				aria-label="이 기기 알림 설정"
				className="ob-header-circle relative size-10 rounded-full p-0"
				onClick={() => {
					track("push_dialog_opened", { visualState });
					setOpen(true);
				}}
				size="icon"
				title={meta.heading}
				type="button"
				variant="ghost"
			>
				<TriggerGlyph capability={capability} enabled={enabled} />
				{enabled && (
					<span
						aria-hidden
						className="bg-primary ring-background absolute top-2 right-2 size-2 rounded-full ring-2"
					/>
				)}
			</Button>
			<Dialog onOpenChange={setOpen} open={open}>
				<PushDialogBody
					includePaymentNotice={props.includePaymentNotice}
					state={state}
				/>
			</Dialog>
		</>
	);
}
