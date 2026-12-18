import { formatPhoneInput } from "@jwc/form-core/field-types/text";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { FormRow } from "@jwc/ui-patterns/components/form-controls";
import { Button } from "@jwc/ui/components/button";
import { Input } from "@jwc/ui/components/input";
import { ArrowLeft, KeyRound, Loader2, Send } from "lucide-react";
import type { ReactNode } from "react";

import { LOOKUP_CODE_LENGTH, normalizeLookupCode } from "../domain/lookup";

export interface LookupDraft {
	code: string;
	name: string;
	phone: string;
}

function LookupErrorBanner({ error }: { error: string | null }) {
	return error ? (
		<Callout role="alert" tone="danger">
			<p>{error}</p>
		</Callout>
	) : null;
}

function IdentityFields(props: {
	draft: LookupDraft;
	fieldErrors: Partial<Record<"name" | "phone", string>>;
	onChange: (patch: Partial<LookupDraft>) => void;
}) {
	return (
		<>
			<FormRow error={props.fieldErrors.name} label="이름">
				{(ids) => (
					<Input
						aria-describedby={ids.describedBy}
						aria-invalid={ids.invalid || undefined}
						autoComplete="name"
						id={ids.inputId}
						maxLength={40}
						onChange={(e) => props.onChange({ name: e.target.value })}
						placeholder="신청할 때 적은 이름"
						value={props.draft.name}
					/>
				)}
			</FormRow>
			<FormRow error={props.fieldErrors.phone} label="휴대폰 번호">
				{(ids) => (
					<Input
						aria-describedby={ids.describedBy}
						aria-invalid={ids.invalid || undefined}
						autoComplete="tel"
						id={ids.inputId}
						inputMode="tel"
						onChange={(e) =>
							props.onChange({ phone: formatPhoneInput(e.target.value) })
						}
						placeholder="010-0000-0000"
						type="tel"
						value={props.draft.phone}
					/>
				)}
			</FormRow>
		</>
	);
}

export function LookupIdentityStep(props: {
	draft: LookupDraft;
	error: string | null;
	fieldErrors: Partial<Record<"name" | "phone", string>>;
	humanReady: boolean;
	humanWidget: ReactNode;
	onChange: (patch: Partial<LookupDraft>) => void;
	onSubmit: () => void;
	pending: boolean;
}) {
	return (
		<form
			className="space-y-4"
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				props.onSubmit();
			}}
		>
			<IdentityFields
				draft={props.draft}
				fieldErrors={props.fieldErrors}
				onChange={props.onChange}
			/>
			{props.humanWidget}
			<Button
				className="w-full"
				disabled={props.pending || !props.humanReady}
				size="lg"
				type="submit"
			>
				{props.pending ? (
					<Loader2 aria-hidden className="size-4 animate-spin" />
				) : (
					<Send aria-hidden className="size-4" />
				)}
				인증번호 받기
			</Button>
			<LookupErrorBanner error={props.error} />
		</form>
	);
}

function CodeInputRow(props: {
	code: string;
	codeError: string | null;
	onChangeCode: (next: string) => void;
}) {
	return (
		<FormRow error={props.codeError ?? undefined} label="인증번호 6자리">
			{(ids) => (
				<Input
					aria-describedby={ids.describedBy}
					aria-invalid={ids.invalid || undefined}
					autoComplete="one-time-code"
					autoFocus
					className="tracking-widest tabular-nums"
					id={ids.inputId}
					inputMode="numeric"
					maxLength={LOOKUP_CODE_LENGTH}
					onChange={(event) =>
						props.onChangeCode(normalizeLookupCode(event.target.value))
					}
					pattern="\d{6}"
					placeholder="000000"
					type="text"
					value={props.code}
				/>
			)}
		</FormRow>
	);
}

function CodeActions(props: { onBack: () => void; pending: boolean }) {
	return (
		<div className="flex items-center gap-2">
			<Button
				disabled={props.pending}
				onClick={props.onBack}
				size="lg"
				type="button"
				variant="outline"
			>
				<ArrowLeft aria-hidden className="size-4" />
				다시 입력
			</Button>
			<Button
				className="flex-1"
				disabled={props.pending}
				size="lg"
				type="submit"
			>
				{props.pending ? (
					<Loader2 aria-hidden className="size-4 animate-spin" />
				) : (
					<KeyRound aria-hidden className="size-4" />
				)}
				내역 불러오기
			</Button>
		</div>
	);
}

export function LookupCodeStep(props: {
	code: string;
	codeError: string | null;
	error: string | null;
	onBack: () => void;
	onChangeCode: (next: string) => void;
	onSubmit: () => void;
	pending: boolean;
	phone: string;
}) {
	return (
		<form
			className="space-y-4"
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				props.onSubmit();
			}}
		>
			<Callout title={`${props.phone}로 인증번호를 보냈어요`} tone="info">
				<p>
					신청할 때 적은 이름과 번호가 맞으면 6자리 인증번호가 문자로 도착해요.
					인증번호는 5분간 유효합니다.
				</p>
			</Callout>
			<CodeInputRow
				code={props.code}
				codeError={props.codeError}
				onChangeCode={props.onChangeCode}
			/>
			<CodeActions onBack={props.onBack} pending={props.pending} />
			<LookupErrorBanner error={props.error} />
		</form>
	);
}
