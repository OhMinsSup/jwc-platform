import {
	formatPhoneInput,
	isValidPhone,
	validatePhoneDraft,
} from "@jwc/form-core/field-types/text";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { Button } from "@jwc/ui/components/button";
import { Field, FieldGroup } from "@jwc/ui/components/field";
import { Input } from "@jwc/ui/components/input";
import { Label } from "@jwc/ui/components/label";
import { useForm } from "@tanstack/react-form";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { AppIcon } from "./brand-mark";

export interface AuthFieldDef {
	autoComplete: string;
	hint?: string;
	label: string;
	minLength?: number;
	maxLength?: number;
	inputMode?: "numeric" | "text";
	pattern?: string;
	name: string;
	/** true면 비워 둘 수 있다 (기본: 필수) */
	optional?: boolean;
	type: "text" | "email" | "password" | "tel";
}

interface AuthCardProps {
	children?: ReactNode;
	description?: string;
	fields: AuthFieldDef[];
	footer?: ReactNode;
	/** 실패 시 사용자에게 보여줄 메시지를 반환, 성공 시 null */
	onSubmit: (values: Record<string, string>) => Promise<string | null>;
	submitLabel: string;
	title: string;
}

const NETWORK_FAILURE_MESSAGE =
	"요청을 처리하지 못했습니다. 연결을 확인한 뒤 다시 시도해주세요";
const INVALID_PHONE_MESSAGE =
	"올바른 휴대전화 번호를 입력해주세요 (예: 010-1234-5678)";

async function submitAuth(
	onSubmit: AuthCardProps["onSubmit"],
	values: Record<string, string>,
) {
	try {
		return await onSubmit(values);
	} catch (error) {
		if (!(error instanceof Error)) {
			throw error;
		}
		return NETWORK_FAILURE_MESSAGE;
	}
}

/**
 * 필드 목록(데이터)에서 입력값을 만든 TanStack Form. 입력 형식(required·pattern·길이)은 브라우저 검증이
 * 맡고, 실패 문장은 서버 결과로만 받는다. 제출 중 표시는 폼 상태(isSubmitting)에서 읽는다.
 */
function useAuthForm(
	fields: AuthFieldDef[],
	onSubmit: AuthCardProps["onSubmit"],
) {
	const [error, setError] = useState<string | null>(null);
	const form = useForm({
		defaultValues: Object.fromEntries(
			fields.map((field) => [field.name, ""]),
		) as Record<string, string>,
		onSubmit: async ({ value }) => {
			const invalidTel = fields.find(
				(field) =>
					field.type === "tel" &&
					(value[field.name] ?? "") !== "" &&
					!isValidPhone(value[field.name] ?? ""),
			);
			if (invalidTel) {
				setError(INVALID_PHONE_MESSAGE);
				return;
			}
			setError(await submitAuth(onSubmit, value));
		},
	});
	return { form, error };
}

type AuthForm = ReturnType<typeof useAuthForm>["form"];

function authDescribedBy(field: AuthFieldDef, hasError: boolean) {
	const ids = [
		field.hint ? `${field.name}-hint` : undefined,
		hasError ? `${field.name}-error` : undefined,
	].filter(Boolean);
	return ids.length > 0 ? ids.join(" ") : undefined;
}

function AuthFieldMessages({
	field,
	telError,
}: {
	field: AuthFieldDef;
	telError: string | null;
}) {
	return (
		<>
			{telError && (
				<p
					className="text-destructive-ink type-caption1 font-medium"
					id={`${field.name}-error`}
					role="alert"
				>
					{telError}
				</p>
			)}
			{field.hint && (
				<p
					className="text-faint-foreground type-caption1"
					id={`${field.name}-hint`}
				>
					{field.hint}
				</p>
			)}
		</>
	);
}

function AuthFieldLabel({ field }: { field: AuthFieldDef }) {
	return (
		<Label
			className="text-muted-foreground type-label2 gap-1 font-medium"
			htmlFor={field.name}
		>
			{field.label}
			{field.optional === true && (
				<span className="text-faint-foreground">(선택)</span>
			)}
		</Label>
	);
}

function AuthFieldControl({
	field,
	value,
	onBlur,
	onChange,
}: {
	field: AuthFieldDef;
	value: string;
	onBlur: () => void;
	onChange: (next: string) => void;
}) {
	const [telError, setTelError] = useState<string | null>(null);
	const isTel = field.type === "tel";
	const handleBlur = () => {
		onBlur();
		if (isTel && value !== "" && !isValidPhone(value)) {
			setTelError(INVALID_PHONE_MESSAGE);
		}
	};
	const handleChange = (raw: string) => {
		const next = isTel ? formatPhoneInput(raw) : raw;
		onChange(next);
		if (isTel) {
			setTelError(validatePhoneDraft(next));
		}
	};
	return (
		<Field>
			<AuthFieldLabel field={field} />
			<Input
				aria-describedby={authDescribedBy(field, Boolean(telError))}
				aria-invalid={telError ? true : undefined}
				autoComplete={field.autoComplete}
				id={field.name}
				inputMode={field.inputMode ?? (isTel ? "tel" : undefined)}
				maxLength={field.maxLength}
				minLength={field.minLength}
				name={field.name}
				onBlur={handleBlur}
				onChange={(event) => handleChange(event.target.value)}
				pattern={field.pattern}
				placeholder={isTel ? "010-0000-0000" : undefined}
				required={field.optional !== true}
				type={field.type}
				value={value}
			/>
			<AuthFieldMessages field={field} telError={telError} />
		</Field>
	);
}

function AuthField({ field, form }: { field: AuthFieldDef; form: AuthForm }) {
	return (
		<form.Field name={field.name}>
			{(input) => (
				<AuthFieldControl
					field={field}
					onBlur={input.handleBlur}
					onChange={input.handleChange}
					value={input.state.value ?? ""}
				/>
			)}
		</form.Field>
	);
}

function AuthError({ message }: { message: string | null }) {
	return message ? (
		<Callout role="alert" tone="danger">
			{message}
		</Callout>
	) : null;
}

function AuthHeading({
	title,
	description,
}: {
	title: string;
	description?: string;
}) {
	return (
		<div>
			<AppIcon className="mx-auto mb-6 h-10 w-10" />
			<h1 className="type-title3 font-bold">{title}</h1>
			{description && (
				<p className="text-muted-foreground type-label1 mt-1.5">
					{description}
				</p>
			)}
		</div>
	);
}

function SubmitButton({ form, label }: { form: AuthForm; label: string }) {
	return (
		<form.Subscribe selector={(state) => state.isSubmitting}>
			{(pending) => (
				<Button className="w-full" disabled={pending} size="lg" type="submit">
					{pending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
					{label}
				</Button>
			)}
		</form.Subscribe>
	);
}

/**
 * 로그인/가입 화면 공용 (Montage 인증 카드): 중립 캔버스 가운데 400px 상승 카드, 표식 → 제목 → 입력 → 주 버튼.
 * 필드 목록은 데이터로 받는다.
 */
export function AuthCard({
	title,
	description,
	fields,
	submitLabel,
	footer,
	onSubmit,
	children,
}: AuthCardProps) {
	const { form, error } = useAuthForm(fields, onSubmit);
	return (
		<main className="bg-canvas flex min-h-svh items-center justify-center p-5">
			<div className="bg-card border-border shadow-elev-sm w-full max-w-[400px] rounded-3xl border px-6 py-10 sm:p-10">
				<form
					className="flex flex-col gap-6"
					onSubmit={(event) => {
						event.preventDefault();
						// 버튼은 제출 중 비활성이지만 입력칸의 Enter는 막지 않으므로 여기서도 거른다
						if (form.state.isSubmitting) {
							return;
						}
						void form.handleSubmit();
					}}
				>
					<AuthHeading description={description} title={title} />
					{children}
					<FieldGroup>
						{fields.map((field) => (
							<AuthField field={field} form={form} key={field.name} />
						))}
					</FieldGroup>
					<AuthError message={error} />
					<SubmitButton form={form} label={submitLabel} />
					{footer}
				</form>
			</div>
		</main>
	);
}
