import { isValidPhone } from "@jwc/form-core/field-types/text";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@jwc/ui/components/dialog";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";

import { useHumanCheck } from "../../../platform/ui/human-check";
import { isValidLookupCode } from "../domain/lookup";
import type { LookupSubmissionItem } from "../domain/lookup";
import { LookupCodeStep, LookupIdentityStep } from "./lookup-dialog-steps";
import type { LookupDraft } from "./lookup-dialog-steps";
import {
	useEditSubmissionMutation,
	useRequestCodeMutation,
	useVerifyCodeMutation,
} from "./lookup-mutations";
import { LookupSyncedStep } from "./lookup-synced-step";
import { useWebOtp } from "./use-web-otp";

const INVALID_PHONE = "올바른 휴대전화 번호를 입력해주세요 (예: 010-1234-5678)";
const INVALID_CODE = "6자리 숫자 인증번호를 입력해주세요";
const EMPTY_DRAFT: LookupDraft = { code: "", name: "", phone: "" };

type Step =
	| { kind: "identity" }
	| { challengeId: string; kind: "code" }
	| { items: readonly LookupSubmissionItem[]; kind: "synced" };

function identityErrors(
	draft: LookupDraft,
): Partial<Record<"name" | "phone", string>> {
	return {
		...(draft.name.trim() === "" ? { name: "이름을 입력해주세요" } : {}),
		...(isValidPhone(draft.phone)
			? {}
			: {
					phone:
						draft.phone.trim() === ""
							? "휴대폰 번호를 입력해주세요"
							: INVALID_PHONE,
				}),
	};
}

function useLookupState(turnstileSiteKey: string | null) {
	const [draft, setDraft] = useState<LookupDraft>(EMPTY_DRAFT);
	const [step, setStep] = useState<Step>({ kind: "identity" });
	const [showErrors, setShowErrors] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const human = useHumanCheck(turnstileSiteKey);
	const request = useRequestCodeMutation({
		draft,
		human,
		onCodeRequested: (challengeId) => {
			setShowErrors(false);
			setDraft((prev) => ({ ...prev, code: "" }));
			setStep({ kind: "code", challengeId });
		},
		onError: setError,
	});
	const verify = useVerifyCodeMutation({
		draft,
		onError: setError,
		onSynced: (items) => {
			setStep({ kind: "synced", items });
		},
	});
	return {
		draft,
		error,
		human,
		request,
		setDraft,
		setError,
		setShowErrors,
		setStep,
		showErrors,
		step,
		verify,
	};
}

function useLookupActions(s: ReturnType<typeof useLookupState>) {
	const challengeId = s.step.kind === "code" ? s.step.challengeId : null;
	const triggerVerify = (id: string, code: string, autoFilled = false) => {
		if (!s.verify.isPending && isValidLookupCode(code)) {
			s.verify.mutate({ autoFilled, challengeId: id, code });
		}
	};
	const otp = useWebOtp(challengeId, (receivedCode) => {
		s.setDraft((prev) => ({ ...prev, code: receivedCode }));
		if (challengeId) {
			triggerVerify(challengeId, receivedCode, true);
		}
	});
	return {
		handleCodeChange: (nextCode: string) => {
			const prevLen = s.draft.code.length;
			s.setDraft((prev) => ({ ...prev, code: nextCode }));
			if (challengeId && prevLen < 6 && isValidLookupCode(nextCode)) {
				otp.abort();
				triggerVerify(challengeId, nextCode);
			}
		},
		handleReset: () => {
			otp.abort();
			s.human.reset();
			s.setError(null);
			s.setShowErrors(false);
			s.setStep({ kind: "identity" });
		},
		handleSubmitCode: () => {
			s.setShowErrors(true);
			if (challengeId && isValidLookupCode(s.draft.code)) {
				otp.abort();
				triggerVerify(challengeId, s.draft.code);
			}
		},
		handleSubmitIdentity: () => {
			s.setShowErrors(true);
			if (Object.keys(identityErrors(s.draft)).length === 0 && s.human.ready) {
				s.request.mutate();
			}
		},
	};
}

function useLookupFlow(turnstileSiteKey: string | null) {
	const s = useLookupState(turnstileSiteKey);
	const actions = useLookupActions(s);
	return {
		codeError:
			s.showErrors && !isValidLookupCode(s.draft.code) ? INVALID_CODE : null,
		draft: s.draft,
		error: s.error,
		fieldErrors: s.showErrors ? identityErrors(s.draft) : {},
		...actions,
		human: s.human,
		requestPending: s.request.isPending,
		setDraft: s.setDraft,
		setError: s.setError,
		step: s.step,
		verifyPending: s.verify.isPending,
	};
}

function LookupDialogBody(props: {
	editingId: string | null;
	flow: ReturnType<typeof useLookupFlow>;
	onEdit?: (item: LookupSubmissionItem) => void;
	onOpen: (item: LookupSubmissionItem) => void;
}) {
	const { flow } = props;
	if (flow.step.kind === "code") {
		return (
			<LookupCodeStep
				code={flow.draft.code}
				codeError={flow.codeError}
				error={flow.error}
				onBack={flow.handleReset}
				onChangeCode={flow.handleCodeChange}
				onSubmit={flow.handleSubmitCode}
				pending={flow.verifyPending}
				phone={flow.draft.phone}
			/>
		);
	}
	if (flow.step.kind === "synced") {
		return (
			<LookupSyncedStep
				editingId={props.editingId}
				error={flow.error}
				items={flow.step.items}
				onEdit={props.onEdit}
				onOpen={props.onOpen}
				onRetry={flow.handleReset}
			/>
		);
	}
	return (
		<LookupIdentityStep
			draft={flow.draft}
			error={flow.error}
			fieldErrors={flow.fieldErrors}
			humanReady={flow.human.ready}
			humanWidget={flow.human.widget}
			onChange={(patch) => flow.setDraft((prev) => ({ ...prev, ...patch }))}
			onSubmit={flow.handleSubmitIdentity}
			pending={flow.requestPending}
		/>
	);
}

export interface SubmissionLookupDialogProps {
	onEditSubmission?: (item: LookupSubmissionItem) => Promise<string | null>;
	onOpenChange: (open: boolean) => void;
	open: boolean;
	turnstileSiteKey: string | null;
}

function LookupDialogSession(props: {
	onClose: () => void;
	onEditSubmission?: (item: LookupSubmissionItem) => Promise<string | null>;
	turnstileSiteKey: string | null;
}) {
	const navigate = useNavigate();
	const flow = useLookupFlow(props.turnstileSiteKey);
	const edit = useEditSubmissionMutation(
		props.onEditSubmission,
		flow.setError,
		props.onClose,
	);
	const handleOpenDetail = (item: LookupSubmissionItem) => {
		props.onClose();
		navigate({ params: { id: item.submissionId }, to: "/r/$id" }).catch(
			() => false,
		);
	};
	return (
		<LookupDialogBody
			editingId={edit.editingId}
			flow={flow}
			onEdit={edit.handleEdit}
			onOpen={handleOpenDetail}
		/>
	);
}

/**
 * 다른 기기에서 신청한 내역 불러오기 팝업.
 * 이름 + 휴대폰 번호 → SMS 6자리 인증번호 확인 → 일치하는 신청 내역을 이 기기에 동기화하고 바로 조회·수정한다.
 */
export function SubmissionLookupDialog(props: SubmissionLookupDialogProps) {
	return (
		<Dialog onOpenChange={props.onOpenChange} open={props.open}>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>다른 기기에서 신청했나요?</DialogTitle>
					<DialogDescription>
						이름과 휴대폰 번호로 본인 확인을 마치면 기존 신청 내역을 바로
						불러오고 수정할 수 있어요.
					</DialogDescription>
				</DialogHeader>
				{props.open && (
					<LookupDialogSession
						onClose={() => props.onOpenChange(false)}
						onEditSubmission={props.onEditSubmission}
						turnstileSiteKey={props.turnstileSiteKey}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}
