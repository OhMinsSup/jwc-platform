import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { formatFieldValue } from "@jwc/form-core/field-types/values";
import type {
	ConversationState,
	ConversationTurn,
} from "@jwc/form-core/logic/conversation";
import { Badge } from "@jwc/ui/components/badge";
import { Button } from "@jwc/ui/components/button";
import {
	Drawer,
	DrawerContent,
	DrawerDescription,
	DrawerFooter,
	DrawerHeader,
	DrawerTitle,
} from "@jwc/ui/components/drawer";
import { Separator } from "@jwc/ui/components/separator";
import {
	CheckCircle2,
	FileText,
	MessageSquare,
	RotateCcw,
	SlidersHorizontal,
} from "lucide-react";

import { VenueDirections } from "../components/map-directions";
import { firstEditableFieldOfPage } from "./chat-session";

type AnsweredTurn = Extract<ConversationTurn, { kind: "answered" }>;

interface ChatNavDrawerProps {
	assistantName: string;
	conversation: ConversationState;
	definition: FormDefinition;
	onEditField: (fieldId: string) => void;
	onOpenChange: (open: boolean) => void;
	onOpenHub: () => void;
	onReset?: () => void;
	open: boolean;
}

function pageCompletionOf(
	definition: FormDefinition,
	answeredIds: ReadonlySet<string>,
	pageId: string,
) {
	const page = definition.pages.find((item) => item.id === pageId);
	if (!page) {
		return { done: 0, total: 0 };
	}
	const editable = page.fieldIds.filter((id) => {
		const field = definition.fields.find((item) => item.id === id);
		return field && field.type !== "statement";
	});
	const done = editable.filter((id) => answeredIds.has(id)).length;
	return { done, total: editable.length };
}

function PageNavList(props: {
	activePageId: string | null;
	answeredIds: ReadonlySet<string>;
	definition: FormDefinition;
	onSelectPage: (pageId: string) => void;
}) {
	return (
		<nav aria-label="신청 단계" className="space-y-1">
			{props.definition.pages.map((page, index) => {
				const { done, total } = pageCompletionOf(
					props.definition,
					props.answeredIds,
					page.id,
				);
				const Icon = index === 0 ? MessageSquare : FileText;
				return (
					<Button
						className="ob-drawer-item h-auto w-full justify-between rounded-2xl px-3.5 py-2.5 font-medium"
						data-active={page.id === props.activePageId ? "true" : undefined}
						key={page.id}
						onClick={() => props.onSelectPage(page.id)}
						type="button"
						variant="ghost"
					>
						<span className="flex min-w-0 items-center gap-3">
							<Icon
								aria-hidden="true"
								className="text-muted-foreground size-4 shrink-0"
								strokeWidth={1.75}
							/>
							<span className="type-body2 truncate">{page.title}</span>
						</span>
						{total > 0 && done >= total ? (
							<CheckCircle2
								aria-label="완료"
								className="text-success-ink size-4 shrink-0"
								strokeWidth={2}
							/>
						) : (
							<span className="text-muted-foreground type-caption1 shrink-0 tabular-nums">
								{done}/{total}
							</span>
						)}
					</Button>
				);
			})}
		</nav>
	);
}

function AnsweredTurnList({
	onSelectField,
	turns,
}: {
	onSelectField: (fieldId: string) => void;
	turns: readonly AnsweredTurn[];
}) {
	if (turns.length === 0) {
		return (
			<p className="text-faint-foreground type-caption1 px-3 py-2">
				아직 입력한 답변이 없어요.
			</p>
		);
	}
	return (
		<div className="space-y-0.5">
			{turns.map((turn) => {
				const display =
					turn.skipped || turn.value === undefined
						? "건너뜀"
						: formatFieldValue(turn.field, turn.value);
				return (
					<Button
						className="h-auto w-full flex-col items-start gap-0.5 rounded-xl px-3 py-2 text-start font-normal"
						key={turn.field.id}
						onClick={() => onSelectField(turn.field.id)}
						type="button"
						variant="ghost"
					>
						<span className="text-muted-foreground type-caption1 w-full truncate">
							{turn.field.label}
						</span>
						<span className="type-label1 text-foreground w-full truncate font-medium">
							{display}
						</span>
					</Button>
				);
			})}
		</div>
	);
}

function DrawerBottomBar({
	onOpenHub,
	onReset,
}: {
	onOpenHub: () => void;
	onReset?: () => void;
}) {
	return (
		<DrawerFooter className="border-rule flex-row items-center justify-between gap-2 border-t px-4 py-3">
			<Button
				aria-label="에이전트 정보 열기"
				className="size-10 rounded-full"
				onClick={onOpenHub}
				size="icon"
				type="button"
				variant="outline"
			>
				<SlidersHorizontal
					aria-hidden="true"
					className="size-4"
					strokeWidth={1.75}
				/>
			</Button>
			{onReset && (
				<Button
					className="h-10 rounded-full px-4"
					onClick={onReset}
					size="sm"
					type="button"
					variant="outline"
				>
					<RotateCcw aria-hidden="true" className="size-3.5" strokeWidth={2} />
					<span>처음부터 다시</span>
				</Button>
			)}
		</DrawerFooter>
	);
}

function activePageIdOf(
	definition: FormDefinition,
	conversation: ConversationState,
): string | null {
	if (conversation.stage.kind !== "question") {
		return null;
	}
	const { id } = conversation.stage.field;
	return definition.pages.find((p) => p.fieldIds.includes(id))?.id ?? null;
}

function DrawerTopHeader({
	assistantName,
	completed,
	formTitle,
	total,
}: {
	assistantName: string;
	completed: number;
	formTitle: string;
	total: number;
}) {
	return (
		<DrawerHeader className="px-4 pt-5 pr-12 pb-3">
			<div className="flex items-center gap-2">
				<DrawerTitle className="type-title3 truncate font-bold">
					{assistantName}
				</DrawerTitle>
				<Badge className="rounded-full tabular-nums" variant="secondary">
					{completed} / {total}
				</Badge>
			</div>
			<DrawerDescription className="truncate">{formTitle}</DrawerDescription>
		</DrawerHeader>
	);
}

function answeredTurnsOf(conversation: ConversationState): AnsweredTurn[] {
	return conversation.transcript.filter(
		(turn): turn is AnsweredTurn => turn.kind === "answered",
	);
}

function DrawerBody(props: {
	answeredTurns: readonly AnsweredTurn[];
	conversation: ConversationState;
	definition: FormDefinition;
	onSelectField: (fieldId: string) => void;
	onSelectPage: (pageId: string) => void;
}) {
	const { answeredTurns, conversation, definition } = props;
	const answeredIds = new Set(answeredTurns.map((turn) => turn.field.id));
	return (
		<div className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
			<PageNavList
				activePageId={activePageIdOf(definition, conversation)}
				answeredIds={answeredIds}
				definition={definition}
				onSelectPage={props.onSelectPage}
			/>
			<Separator decorative />
			<VenueDirections variant="compact" />
			<Separator decorative />
			<section aria-label="입력한 답변" className="space-y-2">
				<h3 className="text-muted-foreground type-caption1 px-3 font-semibold">
					입력한 답변
				</h3>
				<AnsweredTurnList
					onSelectField={props.onSelectField}
					turns={answeredTurns}
				/>
			</section>
		</div>
	);
}

/** Naver Bird 스타일 왼쪽 슬라이드 내비게이션 드로어: 단계 이동 · 길찾기 · 답변 수정 · 초기화 */
export function ChatNavDrawer(props: ChatNavDrawerProps) {
	const { assistantName, conversation, definition, onOpenChange, open } = props;
	const answeredTurns = answeredTurnsOf(conversation);
	const closeAfter = (action: () => void) => () => {
		action();
		onOpenChange(false);
	};
	const selectPage = (pageId: string) => {
		const target = firstEditableFieldOfPage(definition, pageId);
		if (target) {
			props.onEditField(target);
		}
		onOpenChange(false);
	};
	return (
		<Drawer onOpenChange={onOpenChange} open={open} side="left">
			<DrawerContent className="bg-background gap-0 p-0">
				<DrawerTopHeader
					assistantName={assistantName}
					completed={conversation.progress.completed}
					formTitle={definition.title}
					total={conversation.progress.total}
				/>
				<DrawerBody
					answeredTurns={answeredTurns}
					conversation={conversation}
					definition={definition}
					onSelectField={(id) => closeAfter(() => props.onEditField(id))()}
					onSelectPage={selectPage}
				/>
				<DrawerBottomBar
					onOpenHub={props.onOpenHub}
					onReset={props.onReset ? closeAfter(props.onReset) : undefined}
				/>
			</DrawerContent>
		</Drawer>
	);
}
