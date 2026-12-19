import { Button } from "@jwc/ui/components/button";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "@jwc/ui/components/drawer";
import { PUSH_DRAWER_CONTENT_CLASS } from "@jwc/ui/components/push-drawer";
import { cn } from "@jwc/ui/lib/utils";
import { Equal } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { VenueDirections } from "../components/map-directions";
import { AgentAvatar } from "./agent-avatar";
import {
	ChatSubmissionRoomsSection,
	DrawerGitHubLink,
} from "./chat-drawer-rooms";
import type { ChatSubmissionRoom } from "./chat-drawer-rooms";

type ShellMood = NonNullable<ComponentProps<typeof AgentAvatar>["mood"]>;

/** 대화형 화면(작성·신청 내역) 공통 플로팅 상단 헤더 */
export function ChatShellHeader(props: {
	assistantName: string;
	drawerOpen?: boolean;
	formTitle: string;
	mood: ShellMood;
	onOpenDrawer: () => void;
	statusSlot?: ReactNode;
}) {
	return (
		<header className="ob-header">
			<div className="ob-header-inner flex h-14 items-center justify-between gap-2">
				<div className="flex min-w-0 items-center gap-2.5">
					<AgentAvatar mood={props.mood} size="md" />
					<div className="ob-agent-pill flex h-9 max-w-full min-w-0 items-center gap-1 rounded-full px-3.5">
						<span className="type-label1 truncate font-semibold">
							{props.assistantName}
						</span>
						<span className="ob-header-subtitle text-muted-foreground type-caption1 truncate font-normal">
							· {props.formTitle}
						</span>
					</div>
				</div>
				<div className="flex shrink-0 items-center gap-2">
					{props.statusSlot}
					<Button
						aria-expanded={props.drawerOpen}
						aria-haspopup="dialog"
						aria-label="대화 메뉴 열기"
						className="ob-header-circle size-10 rounded-full p-0"
						onClick={props.onOpenDrawer}
						size="icon"
						type="button"
						variant="ghost"
					>
						<Equal aria-hidden="true" className="size-4" strokeWidth={2} />
					</Button>
				</div>
			</div>
		</header>
	);
}

export interface ChatShellDrawerProps {
	activeSubmissionId?: string;
	assistantName: string;
	badge?: ReactNode;
	footerAction?: ReactNode;
	formTitle: string;
	githubUrl?: string;
	mood: ShellMood;
	onOpenChange: (open: boolean) => void;
	onOpenLookup?: () => void;
	onSelectSubmission?: (submissionId: string) => void;
	open: boolean;
	submissions?: readonly ChatSubmissionRoom[];
	topSlot?: ReactNode;
}

function ShellDrawerHeader(props: {
	assistantName: string;
	badge?: ReactNode;
	formTitle: string;
	mood: ShellMood;
}) {
	return (
		<DrawerHeader className="ob-drawer-hero px-4 pt-5 pr-12 pb-4">
			<div className="flex items-center gap-3">
				<AgentAvatar mood={props.mood} size="md" />
				<div className="min-w-0 flex-1">
					<div className="flex items-center gap-1.5">
						<DrawerTitle className="type-headline1 truncate font-bold">
							{props.assistantName}
						</DrawerTitle>
						{props.badge}
					</div>
					<DrawerDescription className="type-caption1 truncate">
						{props.formTitle}
					</DrawerDescription>
				</div>
			</div>
		</DrawerHeader>
	);
}

function ShellDrawerFooter(props: {
	footerAction?: ReactNode;
	githubUrl?: string;
}) {
	if (
		(props.footerAction === undefined || props.footerAction === null) &&
		!props.githubUrl
	) {
		return null;
	}
	return (
		<DrawerFooter className="gap-1 px-3 pt-1 pb-[max(12px,env(safe-area-inset-bottom))]">
			{props.footerAction}
			{props.githubUrl && <DrawerGitHubLink href={props.githubUrl} />}
		</DrawerFooter>
	);
}

/** 대화형 화면 공통 좌측 push 서랍 (헤더 · 신청 내역 목록 · 길찾기 · GitHub) */
export function ChatShellDrawer(props: ChatShellDrawerProps) {
	const handleOpenLookup = props.onOpenLookup
		? () => {
				props.onOpenLookup?.();
				props.onOpenChange(false);
			}
		: undefined;
	const handleSelectSubmission = props.onSelectSubmission
		? (id: string) => {
				props.onSelectSubmission?.(id);
				props.onOpenChange(false);
			}
		: undefined;
	return (
		<Drawer
			onOpenChange={props.onOpenChange}
			open={props.open}
			push
			side="left"
		>
			<DrawerContent
				className={cn(PUSH_DRAWER_CONTENT_CLASS, "bg-background gap-0 p-0")}
			>
				<ShellDrawerHeader
					assistantName={props.assistantName}
					badge={props.badge}
					formTitle={props.formTitle}
					mood={props.mood}
				/>
				<div className="flex flex-1 flex-col gap-5 overflow-y-auto overscroll-contain px-3 pt-1 pb-4">
					{props.topSlot}
					<ChatSubmissionRoomsSection
						activeSubmissionId={props.activeSubmissionId}
						onOpenLookup={handleOpenLookup}
						onSelectSubmission={handleSelectSubmission}
						submissions={props.submissions}
					/>
					<div className="mt-auto pt-2">
						<VenueDirections className="rounded-3xl" variant="compact" />
					</div>
				</div>
				<ShellDrawerFooter
					footerAction={props.footerAction}
					githubUrl={props.githubUrl}
				/>
			</DrawerContent>
		</Drawer>
	);
}
