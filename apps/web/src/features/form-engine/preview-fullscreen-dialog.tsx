import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import { Button } from "@jwc/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@jwc/ui/components/dialog";
import { PushDrawerScope } from "@jwc/ui/components/push-drawer";
import { Minimize2, RotateCcw } from "lucide-react";
import type { ReactNode } from "react";

export interface FullscreenPreviewDialogProps {
	children: ReactNode;
	isChat: boolean;
	onClose: () => void;
	onReset: () => void;
	open: boolean;
	resetLabel: string;
	title: string;
}

function FullscreenPreviewHeader({
	onClose,
	onReset,
	resetLabel,
	title,
}: {
	onClose: () => void;
	onReset: () => void;
	resetLabel: string;
	title: string;
}) {
	return (
		<header className="bg-card/95 border-rule flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur sm:px-5">
			<div className="flex min-w-0 flex-1 items-center gap-2">
				<StatusBadge label="미리보기" tone="brand" />
				<DialogTitle className="type-label1 min-w-0 truncate font-semibold">
					{title}
				</DialogTitle>
				<DialogDescription className="sr-only">
					저장된 초안을 실제 신청 화면처럼 전체 화면으로 미리봅니다. 실제로
					제출되지 않습니다.
				</DialogDescription>
			</div>
			<div className="flex shrink-0 flex-wrap items-center gap-1.5 sm:gap-2">
				<Button onClick={onReset} size="sm" variant="ghost">
					<RotateCcw aria-hidden className="h-4 w-4" />
					{resetLabel}
				</Button>
				<Button onClick={onClose} size="sm" variant="outline">
					<Minimize2 aria-hidden className="h-4 w-4" />
					전체 화면 닫기
				</Button>
			</div>
		</header>
	);
}

function FullscreenPreviewBody({
	children,
	isChat,
	title,
}: {
	children: ReactNode;
	isChat: boolean;
	title: string;
}) {
	if (isChat) {
		return (
			<div className="mx-auto flex min-h-full w-full max-w-3xl flex-col sm:px-6">
				{children}
			</div>
		);
	}
	return (
		<div className="mx-auto w-full max-w-2xl px-4 pt-6 pb-16 sm:px-6 sm:pt-8 sm:pb-20">
			<p className="text-muted-foreground mb-4 text-sm font-semibold">
				{title}
			</p>
			{children}
		</div>
	);
}

/** 관리자 미리보기를 전체 뷰포트 오버레이로 렌더링해 실제 신청 화면처럼 확인한다 */
export function FullscreenPreviewDialog({
	children,
	isChat,
	onClose,
	onReset,
	open,
	resetLabel,
	title,
}: FullscreenPreviewDialogProps) {
	return (
		<Dialog
			onOpenChange={(next) => !next && onClose()}
			open={open}
			presentation="dialog"
		>
			{/* 키보드가 열린 동안에는 창 자체를 보이는 영역(visual viewport)에 맞춘다: iOS는 화면을 줄이지 않고 위로 밀어 올린다.
			    body 밖(포털)에 그려지므로 좌우 safe area를 직접 둔다 */}
			<DialogContent
				className="bg-background fixed inset-0 top-0 left-0 flex h-dvh w-dvw max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] shadow-none transition-none in-data-keyboard:top-(--visual-viewport-top) in-data-keyboard:h-(--visual-viewport-height) data-closed:animate-none data-open:animate-none sm:max-w-none"
				showCloseButton={false}
			>
				{/* 대화 메뉴(왼쪽 서랍)가 열리면 미리보기 화면 전체가 함께 오른쪽으로 밀린다 */}
				<PushDrawerScope
					className="flex min-h-0 flex-1 flex-col"
					frameClassName="flex min-h-0 flex-1 flex-col"
				>
					<FullscreenPreviewHeader
						onClose={onClose}
						onReset={onReset}
						resetLabel={resetLabel}
						title={title}
					/>
					{/* 창이 이미 키보드 위로 줄었으므로 안쪽 입력창을 한 번 더 올리지 않는다.
				    Dialog가 창에 인라인으로 쓰는 --keyboard-inset을 이 스크롤 영역에서 0으로 덮는다 */}
					<div className="jwc-preview-fullscreen flex-1 overflow-x-hidden overflow-y-auto [--keyboard-inset:0px]">
						{open && (
							<FullscreenPreviewBody isChat={isChat} title={title}>
								{children}
							</FullscreenPreviewBody>
						)}
					</div>
				</PushDrawerScope>
			</DialogContent>
		</Dialog>
	);
}
