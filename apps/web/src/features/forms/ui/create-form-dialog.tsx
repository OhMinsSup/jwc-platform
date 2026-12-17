import { Callout } from "@jwc/ui-patterns/components/callout";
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
import { RadioGroup, RadioGroupItem } from "@jwc/ui/components/radio-group";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Plus } from "lucide-react";
import { useId, useState } from "react";

import { SLUG_SOURCE } from "../../../platform/identifiers";
import { createFormFn } from "../functions/admin";
import { formQueryKeys } from "../queries";

/** 템플릿 선택지 (서버 FORM_TEMPLATES 키와 같다) */
const TEMPLATES = [
	{
		value: "blank",
		label: "빈 폼",
		description: "이름·전화번호만 있는 시작점",
	},
	{
		value: "retreat2026",
		label: "수련회 신청서 예시",
		description: "조건 분기, 회비, 문자 알림이 들어 있는 완성본",
	},
] as const;
type Template = (typeof TEMPLATES)[number]["value"];

function TemplatePicker({
	value,
	onChange,
}: {
	value: Template;
	onChange: (value: Template) => void;
}) {
	const groupId = useId();
	return (
		<RadioGroup
			aria-label="템플릿"
			className="grid gap-2 sm:grid-cols-2"
			onValueChange={(next) => {
				if (next !== null) {
					onChange(next);
				}
			}}
			value={value}
		>
			{TEMPLATES.map((template) => {
				const id = `${groupId}-${template.value}`;
				return (
					<Label
						className="has-data-checked:border-foreground has-data-checked:bg-muted flex cursor-pointer items-start gap-3 rounded-lg border p-3 font-normal transition-colors"
						htmlFor={id}
						key={template.value}
					>
						<RadioGroupItem className="mt-0.5" id={id} value={template.value} />
						<span className="space-y-0.5">
							<span className="block text-sm font-medium">
								{template.label}
							</span>
							<span className="text-muted-foreground block text-xs leading-relaxed">
								{template.description}
							</span>
						</span>
					</Label>
				);
			})}
		</RadioGroup>
	);
}

interface CreateFormValues {
	slug: string;
	template: Template;
	title: string;
}

const EMPTY_FORM: CreateFormValues = { slug: "", template: "blank", title: "" };

/** 제출 → 생성 → 목록 쿼리 무효화 → 편집 화면 이동. 실패 메시지는 값으로 받는다 */
function useCreateForm() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [error, setError] = useState<string | null>(null);
	const mutation = useMutation({
		mutationFn: (value: CreateFormValues) => createFormFn({ data: value }),
	});
	const form = useForm({
		defaultValues: EMPTY_FORM,
		onSubmit: async ({ value }) => {
			setError(null);
			try {
				const result = await mutation.mutateAsync(value);
				if (!result.ok) {
					setError(result.message);
					return;
				}
				await queryClient.invalidateQueries({
					queryKey: formQueryKeys.adminList(),
				});
				await navigate({
					to: "/admin/forms/$formId",
					params: { formId: result.data },
				});
			} catch {
				setError("폼을 만들지 못했습니다. 잠시 후 다시 시도해주세요.");
			}
		},
	});
	return { form, error, clearError: () => setError(null) };
}

type CreateFormApi = ReturnType<typeof useCreateForm>["form"];

function TitleField({ form }: { form: CreateFormApi }) {
	return (
		<form.Field name="title">
			{(field) => (
				<div className="space-y-1.5">
					<Label htmlFor="new-form-title">제목</Label>
					<Input
						id="new-form-title"
						maxLength={100}
						name="title"
						onBlur={field.handleBlur}
						onChange={(event) => field.handleChange(event.target.value)}
						placeholder="2027 겨울 수련회 신청"
						required
						value={field.state.value}
					/>
				</div>
			)}
		</form.Field>
	);
}

function SlugField({ form }: { form: CreateFormApi }) {
	return (
		<form.Field name="slug">
			{(field) => (
				<div className="space-y-1.5">
					<Label htmlFor="new-form-slug">주소</Label>
					<div className="bg-background focus-within:ring-ring flex items-center rounded-md border focus-within:ring-2">
						<span className="text-muted-foreground pl-3 font-mono text-sm">
							/f/
						</span>
						<Input
							aria-describedby="new-form-slug-hint"
							className="border-0 pl-1 font-mono focus-visible:ring-0 focus-visible:ring-offset-0"
							id="new-form-slug"
							name="slug"
							onBlur={field.handleBlur}
							onChange={(event) => field.handleChange(event.target.value)}
							pattern={SLUG_SOURCE}
							placeholder="retreat-2027-winter"
							required
							value={field.state.value}
						/>
					</div>
					<p className="text-muted-foreground text-xs" id="new-form-slug-hint">
						영문 소문자·숫자·하이픈, 2~61자. 만든 뒤에는 바꿀 수 없습니다.
					</p>
				</div>
			)}
		</form.Field>
	);
}

function SubmitButton({ form }: { form: CreateFormApi }) {
	return (
		<form.Subscribe selector={(state) => state.isSubmitting}>
			{(pending) => (
				<Button disabled={pending} type="submit">
					{pending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
					만들고 편집하기
				</Button>
			)}
		</form.Subscribe>
	);
}

/** "새 폼" 버튼 + 생성 대화상자. 만들면 바로 편집 화면으로 이동 */
export function CreateFormDialog() {
	const { form, error, clearError } = useCreateForm();
	return (
		<Dialog onOpenChange={clearError}>
			<DialogTrigger render={<Button />}>
				<Plus aria-hidden className="h-4 w-4" />새 폼
			</DialogTrigger>
			<DialogContent className="sm:max-w-lg">
				<form
					className="space-y-5"
					onSubmit={(event) => {
						event.preventDefault();
						if (form.state.isSubmitting) {
							return;
						}
						void form.handleSubmit();
					}}
				>
					<DialogHeader>
						<DialogTitle>새 폼 만들기</DialogTitle>
						<DialogDescription>
							제목과 주소를 정하고 시작할 템플릿을 고르세요.
						</DialogDescription>
					</DialogHeader>
					<TitleField form={form} />
					<SlugField form={form} />
					<form.Field name="template">
						{(field) => (
							<TemplatePicker
								onChange={field.handleChange}
								value={field.state.value}
							/>
						)}
					</form.Field>
					{error && (
						<Callout role="alert" tone="danger">
							{error}
						</Callout>
					)}
					<DialogFooter>
						<SubmitButton form={form} />
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	);
}
