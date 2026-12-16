import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import { isDisplayOnly } from "@jwc/form-core/definition/fields";
import type { ConversationState } from "@jwc/form-core/logic/conversation";
import { Badge } from "@jwc/ui/components/badge";
import { Button } from "@jwc/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@jwc/ui/components/dialog";
import {
	SegmentedControlItem,
	SegmentedControlRoot,
} from "@jwc/ui/components/segmented-control";
import {
	CheckCircle2,
	FileText,
	RotateCcw,
	SlidersHorizontal,
} from "lucide-react";
import { useState } from "react";

import { VenueDirections } from "../components/map-directions";
import { AgentAvatar } from "./agent-avatar";

type HubTab = "tasks" | "info" | "tools";

interface ChatAgentHubProps {
	assistantName: string;
	conversation: ConversationState;
	definition: FormDefinition;
	onOpenChange: (open: boolean) => void;
	onReset?: () => void;
	open: boolean;
}

function remainingRequiredFields(
	definition: FormDefinition,
	conversation: ConversationState,
): FieldDef[] {
	const answeredIds = new Set(
		conversation.transcript
			.filter((turn) => turn.kind === "answered")
			.map((turn) => turn.field.id),
	);
	return definition.fields.filter(
		(field) =>
			!isDisplayOnly(field) && field.required && !answeredIds.has(field.id),
	);
}

function HubTasksPanel({
	assistantName,
	conversation,
	definition,
}: {
	assistantName: string;
	conversation: ConversationState;
	definition: FormDefinition;
}) {
	const remaining = remainingRequiredFields(definition, conversation);
	const { completed, total } = conversation.progress;
	return (
		<div className="space-y-4">
			<div className="flex items-center justify-between">
				<h3 className="type-headline2 font-semibold">확인할 항목</h3>
				<Badge className="rounded-full tabular-nums" variant="secondary">
					{completed} / {total} 완료
				</Badge>
			</div>
			{remaining.length === 0 ? (
				<div className="bg-raised/60 rounded-2xl px-4 py-8 text-center">
					<p className="type-label1 font-semibold">남은 필수 항목이 없어요</p>
					<p className="text-muted-foreground type-caption1 mt-1">
						{assistantName}가 확인할 내용이 생기면 여기에 보여드려요.
					</p>
				</div>
			) : (
				<ul className="space-y-2">
					{remaining.slice(0, 5).map((field) => (
						<li
							className="bg-card border-border flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5"
							key={field.id}
						>
							<span className="type-label1 truncate font-medium">
								{field.label}
							</span>
							<Badge className="shrink-0 rounded-full">필수</Badge>
						</li>
					))}
					{remaining.length > 5 && (
						<li className="text-muted-foreground type-caption1 px-1">
							외 {remaining.length - 5}개 항목이 남아 있어요.
						</li>
					)}
				</ul>
			)}
		</div>
	);
}

function HubInfoPanel({ definition }: { definition: FormDefinition }) {
	return (
		<div className="space-y-4">
			<h3 className="type-headline2 font-semibold">신청서 안내</h3>
			<div className="bg-card border-border space-y-2 rounded-2xl border p-4">
				<p className="type-body2 font-semibold">{definition.title}</p>
				{definition.description && (
					<p className="text-muted-foreground type-label2 whitespace-pre-line">
						{definition.description}
					</p>
				)}
			</div>
			<div className="space-y-1.5">
				<p className="text-muted-foreground type-caption1 font-semibold">
					구성 단계 ({definition.pages.length}개)
				</p>
				<div className="flex flex-wrap gap-1.5">
					{definition.pages.map((page) => (
						<Badge className="rounded-full" key={page.id} variant="outline">
							{page.title}
						</Badge>
					))}
				</div>
			</div>
			<VenueDirections variant="compact" />
		</div>
	);
}

function HubToolsPanel({
	completed,
	onReset,
	total,
}: {
	completed: number;
	onReset?: () => void;
	total: number;
}) {
	const percent = total > 0 ? Math.round((completed / total) * 100) : 0;
	return (
		<div className="space-y-4">
			<h3 className="type-headline2 font-semibold">대화 도구</h3>
			<div className="bg-card border-border flex items-center justify-between gap-3 rounded-2xl border p-4">
				<div className="min-w-0">
					<p className="type-label1 font-semibold">진행률</p>
					<p className="text-muted-foreground type-caption1 mt-0.5 tabular-nums">
						{total}개 중 {completed}개 답변 ({percent}%)
					</p>
				</div>
				<Badge className="rounded-full tabular-nums">{percent}%</Badge>
			</div>
			{onReset && (
				<div className="bg-card border-border flex items-center justify-between gap-3 rounded-2xl border p-4">
					<div className="min-w-0">
						<p className="type-label1 font-semibold">대화 초기화</p>
						<p className="text-muted-foreground type-caption1 mt-0.5">
							입력한 답변을 비우고 처음부터 다시 시작해요.
						</p>
					</div>
					<Button
						className="shrink-0 rounded-full"
						onClick={onReset}
						size="sm"
						type="button"
						variant="outline"
					>
						<RotateCcw aria-hidden="true" className="size-3.5" />
						<span>초기화</span>
					</Button>
				</div>
			)}
		</div>
	);
}

const HUB_TABS = [
	{ value: "tasks", label: "확인할 항목", Icon: CheckCircle2 },
	{ value: "info", label: "신청서 안내", Icon: FileText },
	{ value: "tools", label: "대화 도구", Icon: SlidersHorizontal },
] as const;

function HubTabBar(props: {
	onTabChange: (next: HubTab) => void;
	tab: HubTab;
}) {
	return (
		<SegmentedControlRoot<HubTab>
			aria-label="에이전트 메뉴"
			className="mt-2 flex w-full rounded-full p-1"
			onValueChange={(next) => next && props.onTabChange(next)}
			value={props.tab}
		>
			{HUB_TABS.map(({ value, label, Icon }) => (
				<SegmentedControlItem
					aria-label={label}
					className="data-checked:border-border h-9 flex-1 rounded-full border border-transparent"
					key={value}
					value={value}
				>
					<Icon aria-hidden="true" className="size-4" />
				</SegmentedControlItem>
			))}
		</SegmentedControlRoot>
	);
}

function HubHero(props: {
	assistantName: string;
	done: boolean;
	formTitle: string;
	onTabChange: (next: HubTab) => void;
	tab: HubTab;
}) {
	return (
		<div className="ob-hub-hero flex flex-col items-center gap-3 px-6 pt-8 pb-5 text-center">
			<div className="ob-hub-avatar-halo">
				<AgentAvatar mood={props.done ? "done" : "listening"} size="lg" />
			</div>
			<div className="min-w-0 space-y-0.5">
				<DialogTitle className="type-title3 font-bold">
					{props.assistantName}
				</DialogTitle>
				<DialogDescription className="type-caption1 truncate">
					{props.formTitle}
				</DialogDescription>
			</div>
			<VenueDirections variant="icons" />
			<HubTabBar onTabChange={props.onTabChange} tab={props.tab} />
		</div>
	);
}

function HubTabContent(props: {
	assistantName: string;
	conversation: ConversationState;
	definition: FormDefinition;
	onReset?: () => void;
	tab: HubTab;
}) {
	if (props.tab === "info") {
		return <HubInfoPanel definition={props.definition} />;
	}
	if (props.tab === "tools") {
		return (
			<HubToolsPanel
				completed={props.conversation.progress.completed}
				onReset={props.onReset}
				total={props.conversation.progress.total}
			/>
		);
	}
	return (
		<HubTasksPanel
			assistantName={props.assistantName}
			conversation={props.conversation}
			definition={props.definition}
		/>
	);
}

/** Naver Bird 스타일 에이전트 허브 오버레이: 대형 아바타 + 3분할 필 탭(확인할 항목 · 신청서 안내 · 대화 도구) */
export function ChatAgentHub(props: ChatAgentHubProps) {
	const { assistantName, conversation, definition, onOpenChange, open } = props;
	const [tab, setTab] = useState<HubTab>("tasks");
	const handleReset = props.onReset
		? () => {
				props.onReset?.();
				onOpenChange(false);
			}
		: undefined;
	return (
		<Dialog onOpenChange={onOpenChange} open={open}>
			<DialogContent className="ob-hub-dialog overflow-hidden p-0 sm:max-w-md">
				<HubHero
					assistantName={assistantName}
					done={conversation.stage.kind === "review"}
					formTitle={definition.title}
					onTabChange={setTab}
					tab={tab}
				/>
				<div className="max-h-[50dvh] overflow-y-auto px-6 pb-6">
					<HubTabContent
						assistantName={assistantName}
						conversation={conversation}
						definition={definition}
						onReset={handleReset}
						tab={tab}
					/>
				</div>
			</DialogContent>
		</Dialog>
	);
}
