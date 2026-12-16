import type { Answers } from "@jwc/form-core/answers/value";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { ConversationProgress } from "@jwc/form-core/logic/conversation";
import { Button } from "@jwc/ui/components/button";
import { Check, Loader2 } from "lucide-react";

import { Callout } from "../components/callout";
import { VenueDirections } from "../components/map-directions";
import { ReviewView } from "../form/review-view";
import type { FormSubmitUiState } from "../form/step-parts";
import { AgentAvatar, TypingDots } from "./agent-avatar";

interface ChatReviewTurnProps {
	answers: Answers;
	assistantName: string;
	definition: FormDefinition;
	onEditPage: (pageId: string) => void;
	onSubmit: () => Promise<void> | void;
	preview: boolean;
	progress: ConversationProgress;
	responding?: boolean;
	submitState: FormSubmitUiState;
}

function ReviewLeadContent({ pending }: { pending: boolean }) {
	if (pending) {
		return (
			<div className="flex items-center gap-2">
				<p className="type-body2 font-medium">신청서를 전송하고 있어요</p>
				<TypingDots live />
			</div>
		);
	}
	return (
		<>
			<p className="type-body2 font-medium">
				모든 항목을 입력해 주셨어요. 아래 내용을 확인한 뒤 제출해 주세요.
			</p>
			<p className="text-muted-foreground type-label2 mt-1">
				바꾸고 싶은 항목은 위의 내 답변을 누르거나 아래 수정 버튼으로 바로 고칠
				수 있어요.
			</p>
		</>
	);
}

function ReviewLeadBubble({
	assistantName,
	pending,
	progress,
	responding,
}: {
	assistantName: string;
	pending: boolean;
	progress: ConversationProgress;
	responding: boolean;
}) {
	const showTyping = !pending && responding;
	return (
		<div className="ob-msg-agent">
			<div className="ob-msg-agent-name">
				<span className="text-muted-foreground type-caption1">
					{assistantName}
				</span>
			</div>
			<div className="ob-msg-agent-avatar">
				<AgentAvatar
					mood={pending ? "listening" : "done"}
					progress={progress}
					size="sm"
				/>
			</div>
			<div className="ob-msg-agent-body">
				<div
					className="ob-bubble-agent"
					data-responding={showTyping ? "true" : undefined}
				>
					{showTyping && <TypingDots />}
					<div className="ob-bubble-content">
						<ReviewLeadContent pending={pending} />
					</div>
				</div>
			</div>
		</div>
	);
}

/** 모든 대화 문항이 끝났을 때 OpenBot 요약 스타일로 보여주는 최종 확인·제출 카드 */
export function ChatReviewTurn({
	answers,
	assistantName,
	definition,
	onEditPage,
	onSubmit,
	preview,
	progress,
	responding = false,
	submitState,
}: ChatReviewTurnProps) {
	return (
		<div className="ob-review-turn space-y-4">
			<ReviewLeadBubble
				assistantName={assistantName}
				pending={submitState.pending}
				progress={progress}
				responding={responding}
			/>
			<div className="ob-review-body space-y-4">
				<ReviewView
					answers={answers}
					definition={definition}
					onEdit={onEditPage}
				/>
				<VenueDirections variant="compact" />
				{submitState.humanWidget}
				{submitState.error && (
					<Callout role="alert" tone="danger">
						{submitState.error}
					</Callout>
				)}
				<Button
					className="h-12 w-full rounded-full"
					disabled={preview || submitState.pending || !submitState.ready}
					onClick={onSubmit}
					size="lg"
				>
					{submitState.pending ? (
						<Loader2 className="size-4 animate-spin" strokeWidth={2} />
					) : (
						<Check className="size-4" strokeWidth={2} />
					)}
					{preview ? "미리보기에서는 제출할 수 없습니다" : "제출하기"}
				</Button>
			</div>
		</div>
	);
}
