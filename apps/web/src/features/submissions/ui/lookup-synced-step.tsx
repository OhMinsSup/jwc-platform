import { Callout } from "@jwc/ui-patterns/components/callout";
import { Button } from "@jwc/ui/components/button";
import {
	CheckCircle2,
	Loader2,
	MessageSquareText,
	PencilLine,
} from "lucide-react";

import type { LookupSubmissionItem } from "../domain/lookup";

function SyncedItemCard(props: {
	busy: boolean;
	disabled: boolean;
	item: LookupSubmissionItem;
	onEdit?: (item: LookupSubmissionItem) => void;
	onOpen: (item: LookupSubmissionItem) => void;
}) {
	const { busy, disabled, item } = props;
	return (
		<li className="bg-card border-border space-y-3 rounded-2xl border p-4">
			<div className="flex items-center gap-2">
				<CheckCircle2
					aria-hidden
					className="text-success-ink size-4 shrink-0"
				/>
				<p className="type-body2 truncate font-semibold">{item.formTitle}</p>
			</div>
			<div className="flex flex-wrap gap-2">
				<Button
					className="flex-1"
					disabled={disabled}
					onClick={() => props.onOpen(item)}
					size="sm"
					type="button"
					variant="secondary"
				>
					<MessageSquareText aria-hidden className="size-3.5" />
					채팅방 보기
				</Button>
				{item.editable && props.onEdit && (
					<Button
						className="flex-1"
						disabled={disabled}
						onClick={() => props.onEdit?.(item)}
						size="sm"
						type="button"
					>
						{busy ? (
							<Loader2 aria-hidden className="size-3.5 animate-spin" />
						) : (
							<PencilLine aria-hidden className="size-3.5" />
						)}
						{busy ? "불러오는 중…" : "수정하기"}
					</Button>
				)}
			</div>
		</li>
	);
}

function EmptySyncedResult({ onRetry }: { onRetry: () => void }) {
	return (
		<div className="space-y-4">
			<Callout title="일치하는 신청 내역이 없어요" tone="info">
				<p>신청할 때 적은 이름과 휴대폰 번호를 다시 확인해주세요.</p>
			</Callout>
			<Button
				className="w-full"
				onClick={onRetry}
				size="lg"
				type="button"
				variant="outline"
			>
				다시 찾기
			</Button>
		</div>
	);
}

export function LookupSyncedStep(props: {
	editingId: string | null;
	error: string | null;
	items: readonly LookupSubmissionItem[];
	onEdit?: (item: LookupSubmissionItem) => void;
	onOpen: (item: LookupSubmissionItem) => void;
	onRetry: () => void;
}) {
	if (props.items.length === 0) {
		return <EmptySyncedResult onRetry={props.onRetry} />;
	}
	return (
		<div className="space-y-4">
			<Callout
				title={`${props.items.length}건의 신청 내역을 불러왔어요`}
				tone="success"
			>
				<p>이 기기의 내 신청 내역 목록에도 바로 반영되었습니다.</p>
			</Callout>
			<ul className="space-y-2.5">
				{props.items.map((item) => (
					<SyncedItemCard
						busy={props.editingId === item.submissionId}
						disabled={props.editingId !== null}
						item={item}
						key={item.submissionId}
						onEdit={props.onEdit}
						onOpen={props.onOpen}
					/>
				))}
			</ul>
			{props.error && (
				<Callout role="alert" tone="danger">
					<p>{props.error}</p>
				</Callout>
			)}
		</div>
	);
}
