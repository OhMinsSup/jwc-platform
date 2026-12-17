import { PushDrawerScope } from "@jwc/ui/components/push-drawer";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { BRAND_NAME, BRAND_TAGLINE } from "../brand";
import { AppIcon } from "./brand-mark";

/** 머리/바닥 줄의 폭. 본문 폭(width)과 따로 두어 어느 화면에서나 같은 자리에 표식이 온다 */
const FRAME_WIDTH = "max-w-5xl";

/**
 * 공개 화면 틀 (Montage 캔버스 + 반투명 상단 헤더): 왼쪽 앱 아이콘 + 서비스 이름, 넉넉한 여백.
 * 바닥은 서비스 소개와 신청자가 가장 많이 찾는 안내(신청 내역 확인 방법)를 둔다.
 * 본문 폭은 화면마다 다르다 (목록은 넓게, 입력은 좁게).
 * 신청서 화면처럼 폼에만 집중해야 하는 곳은 `header={false}`로 머리를 뺀다.
 */
export function PublicShell({
	children,
	compact = false,
	header = true,
	headerEnd,
	width = "max-w-2xl",
}: {
	children: ReactNode;
	compact?: boolean;
	header?: boolean;
	headerEnd?: ReactNode;
	width?: string;
}) {
	// 대화 메뉴(왼쪽 서랍)가 열리면 머리·본문·바닥이 한 화면으로 함께 오른쪽으로 밀린다
	return (
		<PushDrawerScope className="flex min-h-svh flex-col">
			{header && <PublicHeader headerEnd={headerEnd} />}
			<main
				className={`mx-auto w-full flex-1 px-4 sm:px-6 ${compact ? "pt-2 pb-4" : "pt-6 pb-16 sm:pt-8 sm:pb-20"} ${width}`}
			>
				{children}
			</main>
			<PublicFooter />
		</PushDrawerScope>
	);
}

function PublicHeader({ headerEnd }: { headerEnd?: ReactNode }) {
	return (
		// 화면 키보드가 열린 동안(<html data-keyboard>)은 고정을 풀어 입력 중인 질문이 보일 자리를 남긴다
		<header className="bg-background/85 border-rule sticky top-0 z-30 border-b backdrop-blur in-data-keyboard:static">
			<div
				className={`mx-auto flex h-16 items-center justify-between gap-3 px-4 sm:px-5 ${FRAME_WIDTH}`}
			>
				<Link
					aria-label={`${BRAND_NAME} 처음 화면`}
					className="focus-visible:ring-ring-halo -ml-1 flex min-w-0 items-center gap-2 rounded-lg px-1 py-1 focus-visible:ring-3 focus-visible:outline-none"
					to="/"
				>
					<AppIcon className="h-7 w-7 shrink-0" />
					<span className="type-headline2 truncate font-bold">
						{BRAND_NAME}
					</span>
				</Link>
				<div className="flex shrink-0 items-center gap-1">
					<Link
						className="text-muted-foreground hover:text-foreground hover:bg-muted type-label1 shrink-0 rounded-lg px-3 py-1.5 font-semibold transition-colors"
						to="/"
					>
						신청서 목록
					</Link>
					{headerEnd}
				</div>
			</div>
		</header>
	);
}

function PublicFooter() {
	return (
		<footer className="border-rule border-t">
			<div
				className={`type-label2 mx-auto flex flex-col gap-2 px-4 py-6 sm:flex-row sm:items-center sm:justify-between sm:px-5 ${FRAME_WIDTH}`}
			>
				<p className="flex items-center gap-2">
					<AppIcon className="h-5 w-5" />
					<span className="font-semibold">{BRAND_NAME}</span>
					<span className="text-faint-foreground">{BRAND_TAGLINE}</span>
				</p>
				<p className="text-faint-foreground">
					신청 내역은 받은 문자의 링크나{" "}
					<Link
						className="hover:text-foreground underline underline-offset-2"
						to="/me"
					>
						내 신청 내역
					</Link>
					에서 확인할 수 있습니다.
				</p>
			</div>
		</footer>
	);
}
