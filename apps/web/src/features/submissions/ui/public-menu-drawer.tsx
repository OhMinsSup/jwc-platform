import { Button } from "@jwc/ui/components/button";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerHeader,
	DrawerTitle,
} from "@jwc/ui/components/drawer";
import { Separator } from "@jwc/ui/components/separator";
import { cn } from "@jwc/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import {
	ChevronRight,
	FileText,
	Menu,
	ReceiptText,
	UserRound,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState, useSyncExternalStore } from "react";

import { BRAND_NAME } from "../../../platform/brand";
import { AppIcon } from "../../../platform/ui/brand-mark";
import { useDevicePushPreference } from "../../push/ui/device-push-preference";
import { DevicePushSection } from "../../push/ui/device-push-section";
import { useDeviceSubmissions } from "./device-submissions";
import type { DeviceSubmissionRecord } from "./device-submissions";

interface PublicMenuDrawerProps {
	currentSubmissionId?: string | null;
	includePaymentNotice?: boolean;
	vapidPublicKey: string | null;
}

const MOBILE_QUERY = "(max-width: 639px)";

function subscribeMobile(listener: () => void): () => void {
	if (
		typeof window === "undefined" ||
		typeof window.matchMedia !== "function"
	) {
		return () => {
			// SSR·비브라우저 환경은 미디어 쿼리 구독 대상이 없다
		};
	}
	const media = window.matchMedia(MOBILE_QUERY);
	media.addEventListener("change", listener);
	return () => media.removeEventListener("change", listener);
}

function isMobileViewport(): boolean {
	if (
		typeof window === "undefined" ||
		typeof window.matchMedia !== "function"
	) {
		return false;
	}
	return window.matchMedia(MOBILE_QUERY).matches;
}

function useIsMobileViewport(): boolean {
	return useSyncExternalStore(subscribeMobile, isMobileViewport, () => false);
}

const subscribeHydration = () => () => {
	// 하이드레이션 완료 여부만 판별하므로 구독 대상이 없다
};

function useHydrated(): boolean {
	return useSyncExternalStore(
		subscribeHydration,
		() => true,
		() => false,
	);
}

function collectTargetSubmissionIds(
	currentSubmissionId: string | null | undefined,
	recent: readonly DeviceSubmissionRecord[],
): readonly string[] {
	const ids: string[] = [];
	if (currentSubmissionId) {
		ids.push(currentSubmissionId);
	}
	for (const item of recent) {
		if (!ids.includes(item.submissionId)) {
			ids.push(item.submissionId);
		}
	}
	return ids;
}

function RecentSubmissionsList(props: {
	currentSubmissionId: string | null | undefined;
	items: readonly DeviceSubmissionRecord[];
	onNavigate: () => void;
}) {
	if (props.items.length === 0) {
		return null;
	}
	return (
		<section aria-label="이 기기 신청 내역" className="space-y-1.5">
			<h3 className="text-muted-foreground type-caption1 px-1 font-semibold">
				이 기기 신청 내역
			</h3>
			<ul className="space-y-1">
				{props.items.map((item) => {
					const isCurrent = item.submissionId === props.currentSubmissionId;
					return (
						<li key={item.submissionId}>
							<Link
								className={cn(
									"hover:bg-muted focus-visible:ring-ring-halo flex items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition-colors focus-visible:ring-3 focus-visible:outline-none",
									isCurrent && "bg-muted/80 font-semibold",
								)}
								onClick={props.onNavigate}
								params={{ id: item.submissionId }}
								to="/r/$id"
							>
								<span className="flex min-w-0 items-center gap-2.5">
									<ReceiptText
										aria-hidden
										className="text-muted-foreground size-4 shrink-0"
									/>
									<span className="type-body2 truncate">{item.formTitle}</span>
								</span>
								<ChevronRight
									aria-hidden
									className="text-faint-foreground size-4 shrink-0"
								/>
							</Link>
						</li>
					);
				})}
			</ul>
		</section>
	);
}

function MenuTriggerButton({
	onOpen,
	showActiveDot,
}: {
	onOpen: () => void;
	showActiveDot: boolean;
}) {
	return (
		<Button
			aria-label="메뉴 열기"
			className="relative"
			onClick={onOpen}
			size="icon-sm"
			type="button"
			variant="ghost"
		>
			<Menu aria-hidden className="size-5" />
			{showActiveDot && (
				<span
					aria-hidden
					className="bg-primary ring-background absolute top-1.5 right-1.5 size-2 rounded-full ring-2"
				/>
			)}
		</Button>
	);
}

/** 서랍 위쪽 이동 메뉴 (표 한 줄 = 링크 하나) */
const MENU_LINKS: readonly {
	icon: LucideIcon;
	label: string;
	to: "/" | "/me";
}[] = [
	{ icon: FileText, label: "신청서 목록", to: "/" },
	{ icon: UserRound, label: "내 신청 내역", to: "/me" },
];

function MenuLinks({ onNavigate }: { onNavigate: () => void }) {
	return (
		<nav aria-label="공개 메뉴" className="space-y-1">
			{MENU_LINKS.map((item) => (
				<Link
					className="hover:bg-muted focus-visible:ring-ring-halo flex items-center justify-between rounded-xl px-3 py-2.5 transition-colors focus-visible:ring-3 focus-visible:outline-none"
					key={item.to}
					onClick={onNavigate}
					to={item.to}
				>
					<span className="flex items-center gap-2.5">
						<item.icon
							aria-hidden
							className="text-muted-foreground size-4 shrink-0"
						/>
						<span className="type-body2 font-medium">{item.label}</span>
					</span>
					<ChevronRight
						aria-hidden
						className="text-faint-foreground size-4 shrink-0"
					/>
				</Link>
			))}
		</nav>
	);
}

function MenuDrawerBody(props: {
	currentSubmissionId: string | null | undefined;
	hydrated: boolean;
	includePaymentNotice: boolean;
	onClose: () => void;
	recentSubmissions: readonly DeviceSubmissionRecord[];
	targetSubmissionIds: readonly string[];
	vapidPublicKey: string | null;
}) {
	return (
		<div className="flex-1 space-y-5 overflow-y-auto px-4 pt-1 pb-5">
			<MenuLinks onNavigate={props.onClose} />

			<RecentSubmissionsList
				currentSubmissionId={props.currentSubmissionId}
				items={props.recentSubmissions}
				onNavigate={props.onClose}
			/>

			{props.hydrated && props.vapidPublicKey && (
				<>
					<Separator decorative />
					<DevicePushSection
						includePaymentNotice={props.includePaymentNotice}
						targetSubmissionIds={props.targetSubmissionIds}
						vapidPublicKey={props.vapidPublicKey}
					/>
				</>
			)}
		</div>
	);
}

function MenuDrawerHeader() {
	return (
		<DrawerHeader className="px-5 pt-4 pr-12 pb-3">
			<div className="flex items-center gap-2">
				<AppIcon className="size-5 shrink-0" />
				<DrawerTitle className="type-headline1 font-bold">
					{BRAND_NAME} 메뉴
				</DrawerTitle>
			</div>
			<DrawerDescription>
				신청서 이동과 이 기기 알림을 관리합니다.
			</DrawerDescription>
		</DrawerHeader>
	);
}

function shouldShowActiveDot(
	hydrated: boolean,
	vapidPublicKey: string | null,
	preferred: boolean,
): boolean {
	return (
		hydrated &&
		Boolean(vapidPublicKey) &&
		preferred &&
		typeof Notification !== "undefined" &&
		Notification.permission === "granted"
	);
}

/** 공개 화면 상단 통합 메뉴(≡) 버튼 + 반응형 드로어(모바일 하단 시트 · 데스크톱 우측 서랍) */
export function PublicMenuDrawer(props: PublicMenuDrawerProps) {
	const [open, setOpen] = useState(false);
	const hydrated = useHydrated();
	const isMobile = useIsMobileViewport();
	const recentSubmissions = useDeviceSubmissions();
	const preferred = useDevicePushPreference();
	const targetSubmissionIds = collectTargetSubmissionIds(
		props.currentSubmissionId,
		recentSubmissions,
	);
	const showActiveDot = shouldShowActiveDot(
		hydrated,
		props.vapidPublicKey,
		preferred,
	);

	return (
		<>
			<MenuTriggerButton
				onOpen={() => setOpen(true)}
				showActiveDot={showActiveDot}
			/>
			<Drawer
				onOpenChange={setOpen}
				open={open}
				side={isMobile ? "bottom" : "right"}
			>
				<DrawerContent
					className={cn(
						"bg-background gap-0 p-0",
						isMobile && "pb-[calc(0.5rem+env(safe-area-inset-bottom))]",
					)}
					showHandle={isMobile}
				>
					<MenuDrawerHeader />
					<MenuDrawerBody
						currentSubmissionId={props.currentSubmissionId}
						hydrated={hydrated}
						includePaymentNotice={props.includePaymentNotice ?? true}
						onClose={() => setOpen(false)}
						recentSubmissions={recentSubmissions}
						targetSubmissionIds={targetSubmissionIds}
						vapidPublicKey={props.vapidPublicKey}
					/>
				</DrawerContent>
			</Drawer>
		</>
	);
}
