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
import { Badge } from "@jwc/ui/components/badge";
import {
	ChevronRight,
	Code2,
	ExternalLink,
	MessageSquareText,
	Smartphone,
} from "lucide-react";

export interface ChatSubmissionRoom {
	formTitle: string;
	submissionId: string;
}

export interface ChatSubmissionRoomsProps {
	activeSubmissionId?: string | null;
	onOpenLookup?: () => void;
	onSelectSubmission?: (submissionId: string) => void;
	submissions?: readonly ChatSubmissionRoom[];
}

function SubmissionRoomRow(props: {
	active: boolean;
	item: ChatSubmissionRoom;
	onSelect?: (submissionId: string) => void;
}) {
	return (
		<li>
			<button
				aria-current={props.active ? "page" : undefined}
				className="ob-drawer-item focus-visible:ring-ring flex w-full items-center justify-between gap-2.5 rounded-full px-3 py-2 text-start focus-visible:ring-2 focus-visible:outline-none"
				data-active={props.active ? "true" : undefined}
				onClick={() => props.onSelect?.(props.item.submissionId)}
				type="button"
			>
				<span className="flex min-w-0 items-center gap-2.5">
					<span
						className={
							props.active
								? "bg-primary text-primary-foreground grid size-7 shrink-0 place-items-center rounded-full"
								: "bg-info-soft text-info-ink grid size-7 shrink-0 place-items-center rounded-full"
						}
					>
						<MessageSquareText
							aria-hidden="true"
							className="size-3.5"
							strokeWidth={1.75}
						/>
					</span>
					<span className="type-label1 text-foreground truncate font-medium">
						{props.item.formTitle}
					</span>
				</span>
				<ChevronRight
					aria-hidden="true"
					className="text-faint-foreground size-3.5 shrink-0"
				/>
			</button>
		</li>
	);
}

function LookupPillButton({ onClick }: { onClick: () => void }) {
	return (
		<button
			className="ob-drawer-pill-btn focus-visible:ring-ring flex h-10 w-full items-center justify-between gap-2 rounded-full px-3.5 text-start focus-visible:ring-2 focus-visible:outline-none"
			onClick={onClick}
			type="button"
		>
			<span className="flex min-w-0 items-center gap-2.5">
				<span className="bg-muted text-muted-foreground grid size-6 shrink-0 place-items-center rounded-full">
					<Smartphone
						aria-hidden="true"
						className="size-3.5"
						strokeWidth={1.75}
					/>
				</span>
				<span className="type-label2 text-foreground truncate font-medium">
					다른 기기에서 신청했나요?
				</span>
			</span>
			<ChevronRight
				aria-hidden="true"
				className="text-faint-foreground size-3.5 shrink-0"
			/>
		</button>
	);
}

/** 왼쪽 채팅 서랍의 "내 신청 내역" 대화방 목록 + "다른 기기에서 신청했나요?" 필 버튼 */
export function ChatSubmissionRoomsSection(props: ChatSubmissionRoomsProps) {
	const items = props.submissions ?? [];
	const hasActions = Boolean(props.onOpenLookup ?? props.onSelectSubmission);
	if (!hasActions && items.length === 0) {
		return null;
	}
	return (
		<section aria-label="내 신청 내역" className="space-y-2">
			<div className="flex items-center justify-between px-3">
				<h3 className="text-faint-foreground type-caption1 font-medium">
					내 신청 내역
				</h3>
				{items.length > 0 && (
					<Badge className="rounded-full tabular-nums" variant="secondary">
						{items.length}
					</Badge>
				)}
			</div>
			{items.length === 0 ? (
				<p className="ob-drawer-note text-muted-foreground type-caption1">
					작성한 신청서가 여기에 채팅방처럼 모여요.
				</p>
			) : (
				<ul className="space-y-1">
					{items.map((item) => (
						<SubmissionRoomRow
							active={item.submissionId === props.activeSubmissionId}
							item={item}
							key={item.submissionId}
							onSelect={props.onSelectSubmission}
						/>
					))}
				</ul>
			)}
			{props.onOpenLookup && <LookupPillButton onClick={props.onOpenLookup} />}
		</section>
	);
}

/** 왼쪽 채팅 서랍 하단 GitHub 저장소 필 링크 */
export function DrawerGitHubLink({ href }: { href: string }) {
	return (
		<a
			aria-label="GitHub 저장소 (새 창에서 열림)"
			className="ob-drawer-item text-faint-foreground hover:text-foreground focus-visible:ring-ring type-caption1 flex items-center justify-between gap-2 rounded-full px-3.5 py-2 font-medium focus-visible:ring-2 focus-visible:outline-none"
			href={href}
			rel="noopener noreferrer"
			target="_blank"
		>
			<span className="flex min-w-0 items-center gap-2">
				<Code2
					aria-hidden="true"
					className="size-3.5 shrink-0"
					strokeWidth={1.75}
				/>
				<span className="truncate">GitHub 저장소</span>
			</span>
			<ExternalLink
				aria-hidden="true"
				className="size-3.5 shrink-0"
				strokeWidth={1.75}
			/>
		</a>
	);
}

/** "처음부터 다시" 확인 대화상자 (실수 초기화 방지 + 수정 모드 안내) */
export function ResetConfirmDialog(props: {
	answeredCount: number;
	isEditingSubmission: boolean;
	onConfirm: () => void;
	onOpenChange: (open: boolean) => void;
	open: boolean;
}) {
	const title = props.isEditingSubmission
		? "수정을 취소하고 처음부터 작성할까요?"
		: "처음부터 다시 작성할까요?";
	const description = props.isEditingSubmission
		? "불러온 신청 내용 수정이 취소되고 새 신청서로 시작합니다. 이미 제출된 신청 내역은 유지됩니다."
		: `지금까지 입력한 ${props.answeredCount}개의 답변이 모두 지워집니다.`;
	return (
		<AlertDialog onOpenChange={props.onOpenChange} open={props.open}>
			<AlertDialogContent size="sm">
				<AlertDialogHeader>
					<AlertDialogTitle>{title}</AlertDialogTitle>
					<AlertDialogDescription>{description}</AlertDialogDescription>
				</AlertDialogHeader>
				<AlertDialogFooter>
					<AlertDialogCancel>
						{props.isEditingSubmission ? "계속 수정" : "취소"}
					</AlertDialogCancel>
					<AlertDialogAction onClick={props.onConfirm} variant="destructive">
						{props.isEditingSubmission ? "새로 작성하기" : "처음부터 시작"}
					</AlertDialogAction>
				</AlertDialogFooter>
			</AlertDialogContent>
		</AlertDialog>
	);
}
