import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@jwc/ui/components/alert-dialog";
import { Button } from "@jwc/ui/components/button";
import type { ReactNode } from "react";

interface SecondaryAction {
	label: string;
	onClick: () => void;
}

/**
 * 되돌리기 어려운 동작 전 확인. @ui-sdk/react AlertDialog 기반이라 포커스 가두기/Esc/복귀와
 * 비동기 확인(`action`이 Promise를 돌려주면 완료될 때까지 닫힘 보류)이 기본 제공된다.
 */
export interface ConfirmDialogProps {
	cancelLabel?: string;
	confirmLabel: string;
	description: ReactNode;
	onCancel: () => void;
	onConfirm: () => void | Promise<void>;
	open: boolean;
	/** 취소/확인 외 보조 동작 (예: "저장하지 않고 이동") */
	secondaryAction?: SecondaryAction;
	title: string;
	tone?: "default" | "destructive";
}

const DESTRUCTIVE_ACTION_CLASS =
	"bg-destructive text-destructive-foreground hover:bg-destructive/90";

export function ConfirmDialog({
	open,
	title,
	description,
	confirmLabel,
	cancelLabel = "취소",
	tone = "default",
	secondaryAction,
	onConfirm,
	onCancel,
}: ConfirmDialogProps) {
	const isText = typeof description === "string";
	return (
		<AlertDialog onOpenChange={(next) => !next && onCancel()} open={open}>
			<AlertDialogContent>
				<AlertDialogHeader>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					{isText ? (
						<AlertDialogDescription>{description}</AlertDialogDescription>
					) : (
						<AlertDialogDescription render={<div />}>
							{description}
						</AlertDialogDescription>
					)}
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>{cancelLabel}</AlertDialogCancel>
					{secondaryAction && (
						<Button onClick={() => secondaryAction.onClick()} variant="ghost">
							{secondaryAction.label}
						</Button>
					)}
					<AlertDialogAction
						action={onConfirm}
						className={
							tone === "destructive" ? DESTRUCTIVE_ACTION_CLASS : undefined
						}
					>
						{confirmLabel}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
