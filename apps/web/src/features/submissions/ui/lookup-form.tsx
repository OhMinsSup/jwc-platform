import {
	formatPhoneInput,
	isValidPhone,
} from "@jwc/form-core/field-types/text";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { FormRow } from "@jwc/ui-patterns/components/form-controls";
import { Button } from "@jwc/ui/components/button";
import { Input } from "@jwc/ui/components/input";
import { useMutation } from "@tanstack/react-query";
import { Loader2, Send } from "lucide-react";
import { useState } from "react";

import { useHumanCheck } from "../../../platform/ui/human-check";
import { requestSubmissionLookupFn } from "../functions";

const INVALID_PHONE = "올바른 휴대전화 번호를 입력해주세요 (예: 010-1234-5678)";
const NETWORK_FAILURE =
	"요청을 보내지 못했습니다. 네트워크 연결을 확인하고 다시 시도해주세요.";

type Outcome =
	| { kind: "idle" }
	| { kind: "sent"; phone: string }
	| { kind: "failed"; message: string };

interface Draft {
	name: string;
	phone: string;
}

/** 입력 확인: 비어 있거나 번호 형식이 틀리면 칸별 오류 (서버도 같은 기준으로 다시 검사한다) */
function draftErrors(draft: Draft): Partial<Record<keyof Draft, string>> {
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

async function sendLookup(
	draft: Draft,
	turnstileToken: string | undefined,
): Promise<Outcome> {
	try {
		const result = await requestSubmissionLookupFn({
			data: { name: draft.name, phone: draft.phone, turnstileToken },
		});
		return result.ok
			? { kind: "sent", phone: draft.phone }
			: { kind: "failed", message: result.message };
	} catch {
		return { kind: "failed", message: NETWORK_FAILURE };
	}
}

function SentNotice({ phone }: { phone: string }) {
	return (
		<output className="block">
			<Callout title={`${phone}로 문자를 보냈어요`} tone="success">
				<p>
					이 번호와 이름으로 신청한 내역이 있으면 신청 내역 링크가 문자로
					도착합니다. 몇 분이 지나도 오지 않으면 신청할 때 적은 이름과 번호가
					맞는지 확인해주세요.
				</p>
			</Callout>
		</output>
	);
}

/** 입력값·검증 표시·전송 상태. 전송은 입력이 맞고 봇 확인을 마쳤을 때만 한다 */
function useLookupForm(turnstileSiteKey: string | null) {
	const [draft, setDraft] = useState<Draft>({ name: "", phone: "" });
	const [showErrors, setShowErrors] = useState(false);
	const [outcome, setOutcome] = useState<Outcome>({ kind: "idle" });
	const human = useHumanCheck(turnstileSiteKey);
	const mutation = useMutation({
		mutationFn: () => sendLookup(draft, human.token),
		onSuccess: (next) => {
			setOutcome(next);
			human.reset();
		},
	});
	const submit = () => {
		setShowErrors(true);
		if (Object.keys(draftErrors(draft)).length === 0 && human.ready) {
			mutation.mutate();
		}
	};
	return {
		draft,
		errors: showErrors ? draftErrors(draft) : {},
		human,
		outcome,
		pending: mutation.isPending,
		setDraft,
		submit,
	};
}

function LookupFields({
	draft,
	errors,
	onChange,
}: {
	draft: Draft;
	errors: Partial<Record<keyof Draft, string>>;
	onChange: (patch: Partial<Draft>) => void;
}) {
	return (
		<>
			<FormRow error={errors.name} label="이름">
				{(ids) => (
					<Input
						aria-describedby={ids.describedBy}
						aria-invalid={ids.invalid || undefined}
						autoComplete="name"
						id={ids.inputId}
						maxLength={40}
						onChange={(event) => onChange({ name: event.target.value })}
						placeholder="신청할 때 적은 이름"
						value={draft.name}
					/>
				)}
			</FormRow>
			<FormRow error={errors.phone} label="휴대폰 번호">
				{(ids) => (
					<Input
						aria-describedby={ids.describedBy}
						aria-invalid={ids.invalid || undefined}
						autoComplete="tel"
						id={ids.inputId}
						inputMode="tel"
						onChange={(event) =>
							onChange({ phone: formatPhoneInput(event.target.value) })
						}
						placeholder="010-0000-0000"
						type="tel"
						value={draft.phone}
					/>
				)}
			</FormRow>
		</>
	);
}

/**
 * 다른 기기에서 신청한 내역 찾기. 찾은 내역은 화면에 보이지 않고 입력한 번호로 링크를 문자로 보낸다
 * (번호 주인만 볼 수 있게). 찾았는지 여부와 관계없이 같은 안내를 보인다.
 */
export function SubmissionLookupForm({
	turnstileSiteKey,
}: {
	turnstileSiteKey: string | null;
}) {
	const form = useLookupForm(turnstileSiteKey);
	return (
		<form
			className="space-y-4"
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				form.submit();
			}}
		>
			<LookupFields
				draft={form.draft}
				errors={form.errors}
				onChange={(patch) => form.setDraft((prev) => ({ ...prev, ...patch }))}
			/>
			{form.human.widget}
			<Button
				className="w-full"
				disabled={form.pending || !form.human.ready}
				size="lg"
				type="submit"
			>
				{form.pending ? (
					<Loader2 aria-hidden className="size-4 animate-spin" />
				) : (
					<Send aria-hidden className="size-4" />
				)}
				문자로 신청 내역 받기
			</Button>
			{form.outcome.kind === "sent" && (
				<SentNotice phone={form.outcome.phone} />
			)}
			{form.outcome.kind === "failed" && (
				<Callout role="alert" tone="danger">
					<p>{form.outcome.message}</p>
				</Callout>
			)}
		</form>
	);
}
