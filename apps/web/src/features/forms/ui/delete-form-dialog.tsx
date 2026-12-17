import type { FormStatus } from "@jwc/form-core/definition/acceptance";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { Button } from "@jwc/ui/components/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@jwc/ui/components/dialog";
import { Input } from "@jwc/ui/components/input";
import { Label } from "@jwc/ui/components/label";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Trash2 } from "lucide-react";
import { useId, useState } from "react";

import { formPath } from "../../../platform/search";
import { pushQueryKeys } from "../../push/queries";
import { submissionQueryKeys } from "../../submissions/queries";
import { deleteFormFn } from "../functions/admin";
import { formQueryKeys } from "../queries";

export interface DeletableForm {
	id: string;
	slug: string;
	status: FormStatus;
	title: string;
}

const DESTRUCTIVE_CONFIRM_CLASS =
	"bg-destructive text-destructive-foreground hover:bg-destructive/90";

function useDeleteFormAction(
	form: DeletableForm,
	onClose: () => void,
	onDeleted?: () => Promise<void> | void,
) {
	const queryClient = useQueryClient();
	const [error, setError] = useState<string | null>(null);
	const mutation = useMutation({
		mutationFn: () => deleteFormFn({ data: { formId: form.id } }),
	});
	const remove = async () => {
		setError(null);
		try {
			const result = await mutation.mutateAsync();
			if (!result.ok) {
				setError(result.message);
				return;
			}
			onClose();
			await onDeleted?.();
			queryClient.removeQueries({ queryKey: formQueryKeys.detail(form.id) });
			queryClient.removeQueries({
				queryKey: formQueryKeys.publicForm(form.slug),
			});
			queryClient.removeQueries({
				queryKey: submissionQueryKeys.list(form.id),
			});
			queryClient.removeQueries({
				queryKey: pushQueryKeys.formSummary(form.id),
			});
			await Promise.all([
				queryClient.invalidateQueries({ queryKey: formQueryKeys.adminList() }),
				queryClient.invalidateQueries({ queryKey: formQueryKeys.openList() }),
			]);
		} catch {
			setError("폼을 삭제하지 못했습니다. 잠시 후 다시 시도해주세요.");
		}
	};
	return { error, pending: mutation.isPending, remove };
}

function DeleteImpactNotes({ form }: { form: DeletableForm }) {
	return (
		<div className="space-y-3">
			{form.status === "open" && (
				<Callout title="현재 접수 중인 폼입니다" tone="warning">
					<p>
						삭제하면 공개 신청 링크({formPath(form.slug)})와 신청 내역 링크가
						즉시 닫힙니다.
					</p>
				</Callout>
			)}
			<ul className="text-muted-foreground type-label2 list-disc space-y-1 pl-4">
				<li>
					초안, 발행 버전, 응답 연결 기록(신청 내역 링크), 문자 발송 이력, 웹
					알림 구독이 영구 삭제됩니다.
				</li>
				<li>
					구글 스프레드시트에 이미 저장된 응답 탭은 삭제되지 않고 그대로
					남습니다.
				</li>
			</ul>
		</div>
	);
}

function DeleteSlugConfirmationField({
	confirmation,
	disabled,
	onChange,
	slug,
}: {
	confirmation: string;
	disabled: boolean;
	onChange: (value: string) => void;
	slug: string;
}) {
	const inputId = useId();
	return (
		<div className="space-y-1.5">
			<Label htmlFor={inputId}>
				확인을 위해 폼 주소{" "}
				<code className="bg-muted rounded px-1.5 py-0.5 font-mono text-xs">
					{slug}
				</code>
				를 입력하세요
			</Label>
			<Input
				autoComplete="off"
				disabled={disabled}
				id={inputId}
				name="confirmSlug"
				onChange={(event) => onChange(event.target.value)}
				placeholder={slug}
				spellCheck={false}
				value={confirmation}
			/>
		</div>
	);
}

function DeleteFormFooter({
	confirmed,
	onClose,
	pending,
}: {
	confirmed: boolean;
	onClose: () => void;
	pending: boolean;
}) {
	return (
		<DialogFooter>
			<Button
				disabled={pending}
				onClick={onClose}
				type="button"
				variant="outline"
			>
				취소
			</Button>
			<Button
				className={DESTRUCTIVE_CONFIRM_CLASS}
				disabled={!confirmed || pending}
				type="submit"
			>
				{pending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
				영구 삭제
			</Button>
		</DialogFooter>
	);
}

interface DeleteFormDialogBodyProps {
	form: DeletableForm;
	onClose: () => void;
	onDeleted?: () => Promise<void> | void;
}

function DeleteFormDialogBody(props: DeleteFormDialogBodyProps) {
	const { form, onClose, onDeleted } = props;
	const [confirmation, setConfirmation] = useState("");
	const { error, pending, remove } = useDeleteFormAction(
		form,
		onClose,
		onDeleted,
	);
	const confirmed = confirmation.trim() === form.slug;

	return (
		<form
			className="space-y-4"
			onSubmit={(event) => {
				event.preventDefault();
				if (confirmed && !pending) {
					void remove();
				}
			}}
		>
			<DialogHeader>
				<DialogTitle>폼을 삭제할까요?</DialogTitle>
				<DialogDescription>
					<strong className="text-foreground font-semibold">
						{form.title}
					</strong>{" "}
					({formPath(form.slug)}) 폼을 삭제합니다. 이 작업은 되돌릴 수 없습니다.
				</DialogDescription>
			</DialogHeader>
			<DeleteImpactNotes form={form} />
			<DeleteSlugConfirmationField
				confirmation={confirmation}
				disabled={pending}
				onChange={setConfirmation}
				slug={form.slug}
			/>
			{error && (
				<Callout role="alert" tone="danger">
					{error}
				</Callout>
			)}
			<DeleteFormFooter
				confirmed={confirmed}
				onClose={onClose}
				pending={pending}
			/>
		</form>
	);
}

/** 폼 주소(slug) 재입력을 요구하는 안전한 폼 삭제 확인 대화상자 */
export function DeleteFormDialog({
	form,
	onDeleted,
	onOpenChange,
}: {
	form: DeletableForm | null;
	onDeleted?: () => Promise<void> | void;
	onOpenChange: (open: boolean) => void;
}) {
	return (
		<Dialog onOpenChange={onOpenChange} open={form !== null}>
			<DialogContent className="sm:max-w-lg">
				{form && (
					<DeleteFormDialogBody
						form={form}
						key={form.id}
						onClose={() => onOpenChange(false)}
						onDeleted={onDeleted}
					/>
				)}
			</DialogContent>
		</Dialog>
	);
}

/** 폼 설정 화면 하단의 폼 삭제 영역. 삭제가 끝나면 관리자 목록으로 이동한다 */
export function DeleteFormSection({ form }: { form: DeletableForm }) {
	const navigate = useNavigate();
	const [open, setOpen] = useState(false);

	return (
		<section
			aria-labelledby="delete-form-heading"
			className="border-destructive-line bg-card max-w-xl space-y-4 rounded-2xl border p-5"
		>
			<div className="space-y-1">
				<h2
					className="text-destructive-ink text-base font-semibold"
					id="delete-form-heading"
				>
					폼 삭제
				</h2>
				<p className="text-muted-foreground text-sm">
					폼과 발행 버전, 응답 연결 기록, 문자 발송 이력, 웹 알림 구독을 영구
					삭제합니다. 구글 스프레드시트의 응답 탭은 그대로 유지됩니다.
				</p>
			</div>
			<div>
				<Button onClick={() => setOpen(true)} variant="destructive">
					<Trash2 aria-hidden className="h-4 w-4" />폼 삭제
				</Button>
			</div>
			<DeleteFormDialog
				form={open ? form : null}
				onDeleted={async () => {
					await navigate({ replace: true, to: "/admin" });
				}}
				onOpenChange={setOpen}
			/>
		</section>
	);
}
