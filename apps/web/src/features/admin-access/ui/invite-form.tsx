import { Callout } from "@jwc/ui-patterns/components/callout";
import { CopyButton } from "@jwc/ui-patterns/components/copy-button";
import { Button } from "@jwc/ui/components/button";
import { Input } from "@jwc/ui/components/input";
import { Label } from "@jwc/ui/components/label";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Loader2, UserPlus } from "lucide-react";
import { useState } from "react";

import { DateTimeText } from "../../../platform/ui/date-time-text";
import { MAX_EMAIL_LENGTH } from "../domain/admin-input";
import { createInviteFn } from "../functions";
import { adminAccessQueryKeys } from "../queries";

interface IssuedInvite {
	code: string;
	email: string;
	expiresAt: number;
}

/** 발급 → 코드 한 번 표시 → 입력 비우기 → 목록 쿼리 무효화. 실패 메시지는 값으로 받는다 */
function useCreateInvite() {
	const queryClient = useQueryClient();
	const [issued, setIssued] = useState<IssuedInvite | null>(null);
	const [error, setError] = useState<string | null>(null);
	const mutation = useMutation({
		mutationFn: (email: string) => createInviteFn({ data: { email } }),
	});
	const form = useForm({
		defaultValues: { email: "" },
		onSubmit: async ({ value, formApi }) => {
			setError(null);
			try {
				const result = await mutation.mutateAsync(value.email);
				if (!result.ok) {
					setError(result.message);
					return;
				}
				setIssued(result.data);
				formApi.reset();
				await queryClient.invalidateQueries({
					queryKey: adminAccessQueryKeys.all,
				});
			} catch {
				setError("초대 코드를 만들지 못했습니다. 잠시 후 다시 시도해주세요.");
			}
		},
	});
	return { form, issued, error };
}

/** 새 코드는 이 화면을 떠나면 다시 볼 수 없다 (서버는 해시만 저장) */
function IssuedCode({ invite }: { invite: IssuedInvite }) {
	return (
		<div className="bg-muted mt-4 space-y-2 rounded-xl p-4">
			<p className="flex items-center gap-2 text-sm font-medium">
				<KeyRound aria-hidden className="text-foreground h-4 w-4" />
				{invite.email} 초대 코드
			</p>
			<div className="bg-background flex items-center justify-between gap-2 rounded-lg border px-3 py-2">
				<code className="font-mono text-sm break-all">{invite.code}</code>
				<CopyButton label="초대 코드 복사" text={invite.code} />
			</div>
			<p className="text-muted-foreground text-xs">
				<DateTimeText value={invite.expiresAt} />
				까지 한 번만 쓸 수 있습니다. 이 코드는 지금만 보이니 복사해서
				전달하세요.
			</p>
		</div>
	);
}

type InviteFormApi = ReturnType<typeof useCreateInvite>["form"];

function InviteSubmitButton({ form }: { form: InviteFormApi }) {
	return (
		<form.Subscribe selector={(state) => state.isSubmitting}>
			{(pending) => (
				<Button disabled={pending} type="submit">
					{pending ? (
						<Loader2 aria-hidden className="h-4 w-4 animate-spin" />
					) : (
						<UserPlus aria-hidden className="h-4 w-4" />
					)}
					초대 코드 만들기
				</Button>
			)}
		</form.Subscribe>
	);
}

function InviteEmailField({ form }: { form: InviteFormApi }) {
	return (
		<form.Field name="email">
			{(field) => (
				<Input
					aria-describedby="invite-email-hint"
					autoComplete="off"
					className="min-w-56 flex-1"
					id="invite-email"
					maxLength={MAX_EMAIL_LENGTH}
					name="email"
					onBlur={field.handleBlur}
					onChange={(event) => field.handleChange(event.target.value)}
					required
					type="email"
					value={field.state.value}
				/>
			)}
		</form.Field>
	);
}

export function InviteForm() {
	const { form, issued, error } = useCreateInvite();
	return (
		<div className="bg-card rounded-xl border p-5">
			<form
				className="space-y-3"
				onSubmit={(event) => {
					event.preventDefault();
					if (form.state.isSubmitting) {
						return;
					}
					void form.handleSubmit();
				}}
			>
				<div className="space-y-1.5">
					<Label htmlFor="invite-email">초대할 이메일</Label>
					<div className="flex flex-wrap gap-2">
						<InviteEmailField form={form} />
						<InviteSubmitButton form={form} />
					</div>
					<p className="text-muted-foreground text-xs" id="invite-email-hint">
						ADMIN_EMAILS와 ADMIN_PHONES에 이메일·인증 번호가 등록된 관리자만
						초대할 수 있습니다.
					</p>
				</div>
				{error && (
					<Callout role="alert" tone="danger">
						{error}
					</Callout>
				)}
			</form>
			<div aria-live="polite">{issued && <IssuedCode invite={issued} />}</div>
		</div>
	);
}
