import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import { Button } from "@jwc/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@jwc/ui/components/dialog";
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
			<DialogContent
				className="bg-background fixed inset-0 top-0 left-0 flex h-dvh w-dvw max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 shadow-none data-closed:animate-none data-open:animate-none sm:max-w-none"
				showCloseButton={false}
			>
				<FullscreenPreviewHeader
					onClose={onClose}
					onReset={onReset}
					resetLabel={resetLabel}
					title={title}
				/>
				<div className="jwc-preview-fullscreen flex-1 overflow-x-hidden overflow-y-auto">
					{open && (
						<FullscreenPreviewBody isChat={isChat} title={title}>
							{children}
						</FullscreenPreviewBody>
					)}
				</div>
			</DialogContent>
		</Dialog>
	);
}
