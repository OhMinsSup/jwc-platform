import { Button } from "@jwc/ui/components/button";
import { Drawer, DrawerContent, DrawerTitle } from "@jwc/ui/components/drawer";
import {
	PUSH_DRAWER_CONTENT_CLASS,
	PushDrawerScope,
} from "@jwc/ui/components/push-drawer";
import { cn } from "@jwc/ui/lib/utils";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import {
	ExternalLink,
	FileText,
	FlaskConical,
	LogOut,
	Menu,
	UsersRound,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { resetAnalytics } from "../analytics/client";
import { authClient } from "../auth-client";
import { BRAND_NAME } from "../brand";
import { AppIcon } from "./brand-mark";

/** 사이드바 메뉴. 화면이 늘면 이 표에 한 줄 추가한다 */
const NAV_ITEMS = [
	{ to: "/admin", label: "폼", icon: FileText },
	{ to: "/admin/admins", label: "관리자", icon: UsersRound },
] as const;
/** 관리자 화면 밖으로 나가는 메뉴. 새 창으로 연다 */
const EXTERNAL_ITEMS = [
	{ href: "/lab", label: "Labs", icon: FlaskConical },
	{ href: "/", label: "공개 사이트", icon: ExternalLink },
] as const;
type NavTarget = (typeof NAV_ITEMS)[number]["to"];

/**
 * 현재 메뉴 = 경로 앞부분이 가장 길게 맞는 항목.
 * Link의 기본 판정(앞부분 일치)은 "/admin"이 모든 하위 화면에서 켜지고, exact는 폼 상세에서 꺼지므로 직접 고른다.
 */
function currentNavTarget(pathname: string): NavTarget | null {
	let best: NavTarget | null = null;
	for (const { to } of NAV_ITEMS) {
		const matches = pathname === to || pathname.startsWith(`${to}/`);
		if (matches && (best === null || to.length > best.length)) {
			best = to;
		}
	}
	return best;
}

interface AdminUser {
	email: string;
	name: string;
}

function BrandMark() {
	return (
		<Link
			className="focus-visible:ring-ring flex items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:outline-none"
			to="/admin"
		>
			<AppIcon className="h-7 w-7 shrink-0" />
			<span className="leading-tight">
				<span className="type-body2 block font-bold">{BRAND_NAME}</span>
				<span className="text-muted-foreground type-label2 block">
					관리자 콘솔
				</span>
			</span>
		</Link>
	);
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
	const current = currentNavTarget(
		useLocation({ select: (location) => location.pathname }),
	);
	return (
		<nav aria-label="관리자 메뉴">
			<ul className="space-y-0.5">
				{NAV_ITEMS.map(({ to, label, icon: Icon }) => (
					<li key={to}>
						<Link
							activeOptions={{ exact: true }}
							aria-current={current === to ? "page" : undefined}
							className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring data-[current=true]:bg-primary-subtle data-[current=true]:text-primary group/nav type-label1 flex h-10 items-center gap-2.5 rounded-full px-3.5 font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none data-[current=true]:font-semibold"
							data-current={current === to}
							onClick={onNavigate}
							to={to}
						>
							<Icon
								aria-hidden
								className="group-data-[current=true]/nav:text-primary size-4"
							/>
							{label}
						</Link>
					</li>
				))}
				{EXTERNAL_ITEMS.map(({ href, label, icon: Icon }) => (
					<li key={href}>
						<a
							className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring type-label1 flex h-10 items-center gap-2.5 rounded-full px-3.5 font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
							href={href}
							rel="noreferrer"
							target="_blank"
						>
							<Icon aria-hidden className="h-4 w-4" />
							{label}
							<span className="sr-only">(새 창)</span>
						</a>
					</li>
				))}
			</ul>
		</nav>
	);
}

function AccountFooter({ admin }: { admin: AdminUser }) {
	const navigate = useNavigate();
	const signOut = async () => {
		await authClient.signOut();
		resetAnalytics();
		await navigate({ to: "/admin/login" });
	};
	const initial = (admin.name || admin.email).slice(0, 1).toUpperCase();
	return (
		<div className="flex items-center gap-2.5 border-t pt-4">
			<span
				aria-hidden
				className="bg-muted flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-medium"
			>
				{initial}
			</span>
			<span className="min-w-0 flex-1 leading-tight">
				<span className="block truncate text-sm font-medium">
					{admin.name || "관리자"}
				</span>
				<span className="text-muted-foreground type-caption1 block truncate">
					{admin.email}
				</span>
			</span>
			<Button
				aria-label="로그아웃"
				className="rounded-full"
				onClick={signOut}
				size="icon"
				title="로그아웃"
				variant="ghost"
			>
				<LogOut aria-hidden className="h-4 w-4" />
			</Button>
		</div>
	);
}

function SidebarBody({
	admin,
	onNavigate,
}: {
	admin: AdminUser;
	/** 메뉴 시트 안: 오른쪽 위 닫기 버튼과 겹치지 않게 표식 줄 오른쪽을 비운다 */
	onNavigate?: () => void;
}) {
	return (
		<div className="flex h-full flex-col gap-7 px-3 py-5">
			<div className={onNavigate ? "pr-10" : undefined}>
				<BrandMark />
			</div>
			<div className="flex-1">
				<NavList onNavigate={onNavigate} />
			</div>
			<AccountFooter admin={admin} />
		</div>
	);
}

/** 작은 화면: 상단 바 + 왼쪽에서 열리는 메뉴 */
function MobileTopbar({ admin }: { admin: AdminUser }) {
	const [open, setOpen] = useState(false);
	return (
		<div className="bg-card border-rule sticky top-0 z-30 flex h-14 items-center justify-between border-b px-4 lg:hidden">
			<BrandMark />
			{/* 밀어내기 서랍은 뿌리를 쥐기 전에는 안쪽을 그리지 않으므로 여는 버튼을 서랍 밖에 둔다 */}
			<Button
				aria-expanded={open}
				aria-haspopup="dialog"
				aria-label="메뉴 열기"
				onClick={() => setOpen(true)}
				size="icon"
				variant="ghost"
			>
				<Menu aria-hidden className="h-5 w-5" />
			</Button>
			<Drawer onOpenChange={setOpen} open={open} push side="left">
				<DrawerContent className={cn(PUSH_DRAWER_CONTENT_CLASS, "p-0")}>
					<DrawerTitle className="sr-only">관리자 메뉴</DrawerTitle>
					<SidebarBody admin={admin} onNavigate={() => setOpen(false)} />
				</DrawerContent>
			</Drawer>
		</div>
	);
}

/**
 * 관리자 화면 골격 (Montage 콘솔 구성): 240px 흰 표면 사이드바와 1px 반투명 경계선으로 본문 캔버스를 나눈다.
 * 본문은 가운데 1152px 열, 작은 화면은 56px 상단 바 + 왼쪽 드로어.
 */
export function AdminShell({
	admin,
	children,
}: {
	admin: AdminUser;
	children: ReactNode;
}) {
	// 작은 화면에서 메뉴(왼쪽 서랍)가 열리면 상단 바와 본문이 함께 오른쪽으로 밀린다
	return (
		<PushDrawerScope className="bg-canvas min-h-svh lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
			<a
				className="bg-card text-foreground border-border focus:ring-ring sr-only z-50 rounded-lg border px-3 py-2 text-sm font-semibold shadow-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:ring-2 focus:outline-none"
				href="#admin-main"
			>
				본문으로 건너뛰기
			</a>
			<aside className="bg-card border-rule sticky top-0 hidden h-svh border-r lg:block">
				<SidebarBody admin={admin} />
			</aside>
			<MobileTopbar admin={admin} />
			<main
				className="mx-auto w-full max-w-6xl min-w-0 px-4 py-6 outline-none sm:px-6 lg:px-10 lg:py-9"
				id="admin-main"
				tabIndex={-1}
			>
				{children}
			</main>
		</PushDrawerScope>
	);
}
