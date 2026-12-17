import { keysOf } from "@jwc/common/object";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { SegmentedControl } from "@jwc/ui-patterns/components/segmented-control";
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
import { Input } from "@jwc/ui/components/input";
import { Label } from "@jwc/ui/components/label";
import { Textarea } from "@jwc/ui/components/textarea";
import { useMutation } from "@tanstack/react-query";
import { Bell, Loader2, Send } from "lucide-react";
import { useId, useState } from "react";

import { formatCount } from "../../../platform/format";
import { PUSH_AUDIENCES } from "../domain/push-policy";
import type { PushAudience } from "../domain/push-policy";
import { sendFormPushFn } from "../functions/admin";

type AudienceCounts = Record<PushAudience, number>;

interface SendPushDialogProps {
	audienceCounts: AudienceCounts;
	enabled: boolean;
	formId: string;
	formTitle: string;
	subscribedDevices: number;
}

type SendFeedback =
	| { kind: "idle" }
	| { kind: "error"; message: string }
	| { kind: "sent"; queuedCount: number; targetSubmissions: number };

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

function SendPushFeedback({ feedback }: { feedback: SendFeedback }) {
	if (feedback.kind === "error") {
		return (
			<Callout role="alert" tone="danger">
				{feedback.message}
			</Callout>
		);
	}
	if (feedback.kind === "sent") {
		return (
			<output className="block">
				<Callout tone="success">
					대상 {formatCount(feedback.targetSubmissions)}건 중 구독된 기기{" "}
					{formatCount(feedback.queuedCount)}대로 웹푸시 발송을 예약했습니다.
				</Callout>
			</output>
		);
	}
	return null;
}

function AudienceField({
	audience,
	counts,
	onChange,
}: {
	audience: PushAudience;
	counts: AudienceCounts;
	onChange: (value: PushAudience) => void;
}) {
	const segments = keysOf(PUSH_AUDIENCES).map((value) => ({
		count: counts[value],
		label: PUSH_AUDIENCES[value].label,
		value,
	}));
	return (
		<div className="space-y-1.5">
			<span className="type-label1 block font-medium">발송 대상</span>
			<SegmentedControl
				className="grid w-full grid-cols-3"
				label="웹푸시 발송 대상"
				onChange={onChange}
				segments={segments}
				value={audience}
			/>
			<p className="text-muted-foreground type-caption1">
				{PUSH_AUDIENCES[audience].description}
			</p>
		</div>
	);
}

function MessageFields({
	body,
	disabled,
	onBodyChange,
	onTitleChange,
	title,
}: {
	body: string;
	disabled: boolean;
	onBodyChange: (value: string) => void;
	onTitleChange: (value: string) => void;
	title: string;
}) {
	const titleId = useId();
	const bodyId = useId();
	return (
		<div className="space-y-4">
			<div className="space-y-1.5">
				<Label htmlFor={titleId}>알림 제목</Label>
				<Input
					disabled={disabled}
					id={titleId}
					maxLength={60}
					onChange={(event) => onTitleChange(event.target.value)}
					required
					value={title}
				/>
			</div>
			<div className="space-y-1.5">
				<Label htmlFor={bodyId}>알림 내용</Label>
				<Textarea
					disabled={disabled}
					id={bodyId}
					maxLength={200}
					onChange={(event) => onBodyChange(event.target.value)}
					placeholder="예: 집결 시간과 준비물을 신청 내역에서 확인해 주세요."
					required
					rows={3}
					value={body}
				/>
			</div>
		</div>
	);
}

interface SendPushDialogBodyProps {
	audienceCounts: AudienceCounts;
	enabled: boolean;
	state: ReturnType<typeof useSendPushState>;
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
	const { audienceCounts, enabled, state } = props;
	const canSend =
		enabled &&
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
			{!enabled && (
				<Callout tone="warning">
					웹푸시 VAPID 키(VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)가 설정되지 않아
					발송할 수 없습니다.
				</Callout>
			)}
			<AudienceField
				audience={state.audience}
				counts={audienceCounts}
				onChange={state.handleAudienceChange}
			/>
			<MessageFields
				body={state.body}
				disabled={!enabled || state.pending}
				onBodyChange={state.handleBodyChange}
				onTitleChange={state.handleTitleChange}
				title={state.title}
			/>
			<SendPushFeedback feedback={state.feedback} />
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
			<div className="flex min-w-0 items-center gap-2.5">
				<Bell aria-hidden className="text-muted-foreground size-4 shrink-0" />
				<p className="type-label1 text-muted-foreground">
					웹 알림 구독 기기{" "}
					<strong className="text-foreground font-semibold tabular-nums">
						{formatCount(subscribedDevices)}대
					</strong>
					{!enabled && " · VAPID 키 미설정"}
				</p>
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
					/>
				</DialogContent>
			</Dialog>
		</div>
	);
}
