import { keysOf } from "@jwc/common/object";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { SegmentedControl } from "@jwc/ui-patterns/components/segmented-control";
import { Input } from "@jwc/ui/components/input";
import { Label } from "@jwc/ui/components/label";
import { Textarea } from "@jwc/ui/components/textarea";
import { useId } from "react";

import { formatCount } from "../../../platform/format";
import { PUSH_AUDIENCES } from "../domain/push-policy";
import type { PushAudience } from "../domain/push-policy";

export type AudienceCounts = Record<PushAudience, number>;

export type SendFeedback =
	| { kind: "idle" }
	| { kind: "error"; message: string }
	| { kind: "sent"; queuedCount: number; targetSubmissions: number };

export function SendPushNotice({
	enabled,
	feedback,
	subscribedDevices,
	targetCount,
}: {
	enabled: boolean;
	feedback: SendFeedback;
	subscribedDevices: number;
	targetCount: number;
}) {
	if (!enabled) {
		return (
			<Callout tone="warning">
				웹푸시 VAPID 키(VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)가 설정되지 않아
				발송할 수 없습니다.
			</Callout>
		);
	}
	if (subscribedDevices === 0) {
		return (
			<Callout tone="info">
				아직 웹 알림을 켠 신청자 기기가 없어 발송할 수 없습니다.
			</Callout>
		);
	}
	if (targetCount === 0) {
		return (
			<Callout tone="info">선택한 대상에 해당하는 응답이 없습니다.</Callout>
		);
	}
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

export function AudienceField({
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

export function MessageFields({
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
