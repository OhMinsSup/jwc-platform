import { Button } from "@jwc/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@jwc/ui/components/dialog";
import { useMutation } from "@tanstack/react-query";
import { Bell, Loader2, Send } from "lucide-react";
import { useState } from "react";

import { formatCount } from "../../../platform/format";
import type { PushAudience } from "../domain/push-policy";
import { sendFormPushFn } from "../functions/admin";
import {
	AudienceField,
	MessageFields,
	SendPushNotice,
} from "./send-push-fields";
import type { AudienceCounts, SendFeedback } from "./send-push-fields";

interface SendPushDialogProps {
	audienceCounts: AudienceCounts;
	enabled: boolean;
	formId: string;
	formTitle: string;
	subscribedDevices: number;
}

const IDLE: SendFeedback = { kind: "idle" };

function useSendPushState(formId: string, defaultTitle: string) {
	const [audience, setAudience] = useState<PushAudience>("all");
	const [title, setTitle] = useState(defaultTitle);
	const [body, setBody] = useState("");
	const [feedback, setFeedback] = useState<SendFeedback>(IDLE);
	const mutation = useMutation({
		mutationFn: () =>
			sendFormPushFn({
				data: { audience, body, formId, title },
			}),
	});
	const handleSubmit = async () => {
		setFeedback(IDLE);
		try {
			const result = await mutation.mutateAsync();
			if (!result.ok) {
				setFeedback({ kind: "error", message: result.message });
				return;
			}
			setFeedback({
				kind: "sent",
				queuedCount: result.data.queuedCount,
				targetSubmissions: result.data.targetSubmissions,
			});
			setBody("");
		} catch {
			setFeedback({
				kind: "error",
				message: "알림 발송을 요청하지 못했습니다. 잠시 후 다시 시도해 주세요.",
			});
		}
	};
	return {
		audience,
		body,
		feedback,
		handleAudienceChange: setAudience,
		handleBodyChange: setBody,
		handleResetFeedback: () => setFeedback(IDLE),
		handleSubmit,
		handleTitleChange: setTitle,
		pending: mutation.isPending,
		title,
	};
}

interface SendPushDialogBodyProps {
	audienceCounts: AudienceCounts;
	enabled: boolean;
	state: ReturnType<typeof useSendPushState>;
	subscribedDevices: number;
}

function SendPushFooter({
	canSend,
	pending,
}: {
	canSend: boolean;
	pending: boolean;
}) {
	return (
		<DialogFooter>
			<Button disabled={!canSend} type="submit">
				{pending ? (
					<Loader2 aria-hidden className="h-4 w-4 animate-spin" />
				) : (
					<Send aria-hidden className="h-4 w-4" />
				)}
				발송 예약
			</Button>
		</DialogFooter>
	);
}

function SendPushDialogBody(props: SendPushDialogBodyProps) {
	const { audienceCounts, enabled, state, subscribedDevices } = props;
	const targetCount = audienceCounts[state.audience];
	const ready = enabled && subscribedDevices > 0;
	const canSend =
		ready &&
		targetCount > 0 &&
		!state.pending &&
		state.title.trim() !== "" &&
		state.body.trim() !== "";
	return (
		<form
			className="space-y-4"
			onSubmit={(event) => {
				event.preventDefault();
				if (canSend) {
					void state.handleSubmit();
				}
			}}
		>
			<DialogHeader>
				<DialogTitle>웹푸시 알림 보내기</DialogTitle>
				<DialogDescription>
					기기 알림을 켠 신청자에게 공지나 입금 리마인더를 보냅니다. 알림을
					누르면 신청 내역 화면으로 이동합니다.
				</DialogDescription>
			</DialogHeader>
			<AudienceField
				audience={state.audience}
				counts={audienceCounts}
				onChange={state.handleAudienceChange}
			/>
			<MessageFields
				body={state.body}
				disabled={!ready || state.pending}
				onBodyChange={state.handleBodyChange}
				onTitleChange={state.handleTitleChange}
				title={state.title}
			/>
			<SendPushNotice
				enabled={enabled}
				feedback={state.feedback}
				subscribedDevices={subscribedDevices}
				targetCount={targetCount}
			/>
			<SendPushFooter canSend={canSend} pending={state.pending} />
		</form>
	);
}

/** 관리자 응답 화면의 웹푸시 요약 바 + 공지/리마인더 발송 다이얼로그 */
export function SendPushBar({
	audienceCounts,
	enabled,
	formId,
	formTitle,
	subscribedDevices,
}: SendPushDialogProps) {
	const state = useSendPushState(formId, formTitle);
	return (
		<div className="bg-card border-border flex flex-wrap items-center justify-between gap-3 rounded-2xl border px-4 py-3 sm:px-5">
			<div className="flex min-w-0 items-start gap-2.5">
				<Bell
					aria-hidden
					className="text-muted-foreground mt-0.5 size-4 shrink-0"
				/>
				<div className="min-w-0 space-y-0.5">
					<p className="type-label1 text-muted-foreground">
						웹 알림 구독 기기{" "}
						<strong className="text-foreground font-semibold tabular-nums">
							{formatCount(subscribedDevices)}대
						</strong>
						{!enabled && " · VAPID 키 미설정"}
					</p>
					<p className="text-muted-foreground type-caption1">
						시트에서 납입여부를 ‘납입’으로 바꾸면 3시간 주기로 입금 확인 알림이
						자동 발송됩니다.
					</p>
				</div>
			</div>
			<Dialog onOpenChange={state.handleResetFeedback}>
				<DialogTrigger render={<Button size="sm" variant="outline" />}>
					<Send aria-hidden className="h-4 w-4" />
					웹푸시 보내기
				</DialogTrigger>
				<DialogContent className="sm:max-w-lg">
					<SendPushDialogBody
						audienceCounts={audienceCounts}
						enabled={enabled}
						state={state}
						subscribedDevices={subscribedDevices}
					/>
				</DialogContent>
			</Dialog>
		</div>
	);
}
