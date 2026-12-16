import { Callout } from "@jwc/ui-patterns/components/callout";
import { CopyButton } from "@jwc/ui-patterns/components/copy-button";

/** 응답 시트 설정 저장 결과 */
export type Feedback =
	| { kind: "idle" }
	| { kind: "saved" }
	| { kind: "failed"; message: string; fieldErrors: Record<string, string> };

export function ServiceAccountNote({ email }: { email: string }) {
	return (
		<Callout role="note" title="스프레드시트 공유가 필요합니다" tone="info">
			<p className="text-muted-foreground text-sm">
				새 스프레드시트를 쓰려면 아래 서비스 계정을 해당 스프레드시트의{" "}
				<strong className="text-foreground font-medium">편집자</strong>로
				공유해주세요.
			</p>
			<span className="bg-muted inline-flex max-w-full items-center gap-1 rounded-md px-2 py-1">
				<code className="min-w-0 font-mono text-xs break-all">{email}</code>
				<CopyButton label="서비스 계정 주소 복사" text={email} />
			</span>
		</Callout>
	);
}

/** 저장 결과. 성공 문장은 output(상태 알림)으로 읽어 준다 */
export function SaveFeedback({ feedback }: { feedback: Feedback }) {
	if (feedback.kind === "failed") {
		return <Callout role="alert" title={feedback.message} tone="danger" />;
	}
	return (
		<output className="block empty:hidden">
			{feedback.kind === "saved" && (
				<Callout title="응답 시트 설정을 저장했습니다." tone="success" />
			)}
		</output>
	);
}

export function MovedResponsesNote() {
	return (
		<Callout
			role="note"
			title="이미 받은 응답은 옮겨지지 않습니다"
			tone="warning"
		>
			<p className="text-muted-foreground text-sm">
				저장하면 이후 응답·응답 목록·납입 변경은 새 위치를 씁니다. 기존 응답이
				필요하면 시트에서 직접 옮겨주세요.
			</p>
		</Callout>
	);
}
