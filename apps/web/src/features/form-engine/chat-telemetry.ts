import type { Answers, AnswerValue } from "@jwc/form-core/answers/value";
import type { ChatTelemetryEvent } from "@jwc/ui-patterns/chat/chat-view";
import { useNavigate } from "@tanstack/react-router";
import { useCallback } from "react";

import { track } from "../../platform/analytics/client";
import {
	readDraftPending,
	setDraftPending,
	setDraftSkipped,
	useDraftSkipped,
	useHasDraftPending,
} from "./store";

const EMPTY_PENDING: Answers = {};

/** 채팅 모드의 건너뜀·임시입력 초안 저장소 바인딩 */
export function useChatDraftBindings(slug: string, preview: boolean) {
	const skipped = useDraftSkipped(slug);
	const hasPending = useHasDraftPending(slug);
	const onPendingChange = useCallback(
		(fieldId: string, value: AnswerValue | undefined) =>
			setDraftPending(slug, fieldId, value),
		[slug],
	);
	const onSkippedChange = useCallback(
		(next: readonly string[]) => setDraftSkipped(slug, next),
		[slug],
	);
	return {
		pending: preview
			? undefined
			: {
					hasValue: hasPending,
					onChange: onPendingChange,
					value: hasPending ? readDraftPending(slug) : EMPTY_PENDING,
				},
		skipped: { onChange: onSkippedChange, value: skipped },
	};
}

/** 채팅 폼 상호작용 이벤트를 개인정보 없는 메타데이터로 PostHog에 기록한다 */
function trackChatTelemetry(slug: string, event: ChatTelemetryEvent): void {
	if (event.kind === "answered") {
		track("chat_question_answered", {
			fieldId: event.fieldId,
			fieldType: event.fieldType,
			formSlug: slug,
			skipped: event.skipped,
			stepIndex: event.stepIndex,
			totalSteps: event.totalSteps,
		});
		return;
	}
	if (event.kind === "edited") {
		track("chat_answer_edited", { fieldId: event.fieldId, formSlug: slug });
		return;
	}
	track("chat_review_reached", {
		answeredCount: event.answeredCount,
		formSlug: slug,
		skippedCount: event.skippedCount,
	});
}

/** 채팅 단계의 내비게이션·초기화·조회 열기 핸들러와 분석 이벤트를 묶는다 */
export function useChatStageActions(
	slug: string,
	preview: boolean,
	onResetDraft: () => void,
	setLookupOpen: (open: boolean) => void,
) {
	const navigate = useNavigate();
	const handleSelect = (submissionId: string) => {
		navigate({ params: { id: submissionId }, to: "/r/$id" }).catch(() => false);
	};
	const handleTelemetry = useCallback(
		(event: ChatTelemetryEvent) => trackChatTelemetry(slug, event),
		[slug],
	);
	const handleReset = () => {
		if (!preview) {
			track("form_draft_reset", { formSlug: slug, mode: "chat" });
		}
		onResetDraft();
	};
	const handleOpenLookup = () => {
		track("lookup_opened", { source: "chat_drawer" });
		setLookupOpen(true);
	};
	return { handleOpenLookup, handleReset, handleSelect, handleTelemetry };
}
