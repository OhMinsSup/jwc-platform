import { PushDrawerScope } from "@jwc/ui/components/push-drawer";
import { cn } from "@jwc/ui/lib/utils";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BRAND_NAME } from "../brand";
import { AppIcon } from "./brand-mark";

/** 머리 줄의 폭. 본문 폭(width)과 따로 두어 어느 화면에서나 같은 자리에 표식이 온다 */
const FRAME_WIDTH = "max-w-5xl";

/**
 * 공개 화면 틀 (Montage 캔버스 + 반투명 상단 헤더): 왼쪽 앱 아이콘 + 서비스 이름, 넉넉한 여백.
 * 본문 폭은 화면마다 다르다 (목록은 넓게, 입력은 좁게).
 * 신청서 화면처럼 폼에만 집중해야 하는 곳은 `header={false}`로 머리를 뺀다.
 */
export function PublicShell({
	children,
	compact = false,
	header = true,
	immersive = false,
	width = "max-w-2xl",
}: {
	children: ReactNode;
	compact?: boolean;
	header?: boolean;
	/** 작은 화면에서 머리 줄 없이 본문이 화면을 꽉 채우고 문서는 스크롤하지 않는다. 본문이 제 높이와 스크롤을 맡는다 */
	immersive?: boolean;
	width?: string;
}) {
	// 대화 메뉴(왼쪽 서랍)가 열리면 머리와 본문이 한 화면으로 함께 오른쪽으로 밀린다
	return (
		<PushDrawerScope className="flex min-h-svh flex-col">
			{header && (
				<a
					className="bg-card text-foreground border-border focus:ring-ring sr-only z-50 rounded-lg border px-3 py-2 text-sm font-semibold shadow-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:ring-2 focus:outline-none"
					href="#main-content"
				>
					본문으로 건너뛰기
				</a>
			)}
			{header && (
				<PublicHeader className={immersive ? "max-lg:hidden" : undefined} />
			)}
			<main
				className={`mx-auto w-full flex-1 px-4 outline-none sm:px-6 ${compact ? "pt-2 pb-0" : "pt-6 pb-16 sm:pt-8 sm:pb-20"} ${width} ${immersive ? "max-lg:p-0" : ""}`}
				data-immersive={immersive}
				id="main-content"
				tabIndex={-1}
			>
				{children}
			</main>
		</PushDrawerScope>
	);
}

function PublicHeader({ className }: { className?: string }) {
	return (
		// 화면 키보드가 열린 동안(<html data-keyboard>)은 고정을 풀어 입력 중인 질문이 보일 자리를 남긴다
		<header
			className={cn(
				"bg-background/85 border-rule sticky top-0 z-30 border-b backdrop-blur in-data-keyboard:static",
				className,
			)}
		>
			<div
				className={`mx-auto flex h-16 items-center px-4 sm:px-5 ${FRAME_WIDTH}`}
			>
				<Link
					aria-label={`${BRAND_NAME} 처음 화면`}
					className="focus-visible:ring-ring -ml-1 flex min-w-0 items-center gap-2 rounded-lg px-1 py-1 focus-visible:ring-2 focus-visible:outline-none"
					to="/"
				>
					<AppIcon className="h-7 w-7 shrink-0" />
					<span className="type-headline2 truncate font-bold">
						{BRAND_NAME}
					</span>
				</Link>
				<nav aria-label="주 메뉴" className="ml-auto">
					<Link
						className="text-muted-foreground hover:text-foreground aria-[current=page]:text-primary focus-visible:ring-ring type-label1 flex h-11 items-center rounded-lg px-3 font-semibold transition-colors focus-visible:ring-2 focus-visible:outline-none"
						to="/lab"
					>
						Labs
					</Link>
				</nav>
			</div>
		</header>
	);
}
