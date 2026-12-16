import { MAX_SHEET_TITLE_LENGTH } from "@jwc/google/spreadsheet-ref";
import { Button } from "@jwc/ui/components/button";
import { Input } from "@jwc/ui/components/input";
import { Label } from "@jwc/ui/components/label";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Loader2 } from "lucide-react";
import { useState } from "react";

import { updateSheetLocationFn } from "../functions/admin";
import type { getSheetSettingsFn } from "../functions/admin";
import { formQueryKeys } from "../queries";
import {
	MovedResponsesNote,
	SaveFeedback,
	ServiceAccountNote,
} from "./sheet-settings-notes";
import type { Feedback } from "./sheet-settings-notes";

export type SheetSettings = Extract<
	Awaited<ReturnType<typeof getSheetSettingsFn>>,
	{ ok: true }
>["data"];

const IDLE: Feedback = { kind: "idle" };

const NETWORK_FAILURE_MESSAGE =
	"저장하지 못했습니다. 네트워크 연결을 확인하고 다시 시도해주세요.";

interface SaveOutcome {
	feedback: Feedback;
	/** 저장에 성공했을 때 서버가 정리한 값 */
	saved: { spreadsheetId: string | null; sheetName: string } | null;
}

/**
 * 서버 함수 호출 → 화면에 보일 결과. 예상된 실패는 결과 값으로 오고,
 * 요청 자체가 실패하면(네트워크·전송 오류) 예외가 나므로 일반 안내로 바꾼다.
 */
async function saveSheetLocation(
	formId: string,
	values: { spreadsheet: string; sheetName: string },
): Promise<SaveOutcome> {
	try {
		const result = await updateSheetLocationFn({
			data: { formId, ...values },
		});
		if (!result.ok) {
			return {
				feedback: {
					kind: "failed",
					message: result.message,
					fieldErrors: result.fieldErrors ?? {},
				},
				saved: null,
			};
		}
		return { feedback: { kind: "saved" }, saved: result.data };
	} catch {
		// 전송 오류의 종류와 무관하게 사용자에게는 같은 안내를 보인다 (서버는 요청을 받지 못했다)
		return {
			feedback: {
				kind: "failed",
				message: NETWORK_FAILURE_MESSAGE,
				fieldErrors: {},
			},
			saved: null,
		};
	}
}

/**
 * 입력값 + 저장. 저장하면 서버가 정리한 값(URL → ID, 앞뒤 공백 제거)으로 입력칸을 다시 채우고,
 * 같은 폼의 요약·설정 쿼리를 무효화한다.
 */
function useSheetLocationForm(settings: SheetSettings) {
	const queryClient = useQueryClient();
	const [feedback, setFeedback] = useState<Feedback>(IDLE);
	const mutation = useMutation({
		mutationFn: (values: { spreadsheet: string; sheetName: string }) =>
			saveSheetLocation(settings.id, values),
	});
	const form = useForm({
		defaultValues: {
			spreadsheet: settings.spreadsheetId,
			sheetName: settings.sheetName,
		},
		// saveSheetLocation은 예외를 던지지 않는다 (전송 오류도 결과로 바꾼다) → 처리 중 표시가 항상 풀린다
		onSubmit: async ({ value, formApi }) => {
			const outcome = await mutation.mutateAsync(value);
			setFeedback(outcome.feedback);
			if (outcome.saved) {
				formApi.reset({
					spreadsheet: outcome.saved.spreadsheetId ?? "",
					sheetName: outcome.saved.sheetName,
				});
				await queryClient.invalidateQueries({
					queryKey: formQueryKeys.detail(settings.id),
				});
			}
		},
	});
	return { form, feedback };
}

function FieldError({ id, message }: { id: string; message?: string }) {
	return message ? (
		<p className="text-destructive text-xs" id={id}>
			{message}
		</p>
	) : null;
}

interface TextFieldProps {
	error?: string;
	onChange: (value: string) => void;
	value: string;
}

function SpreadsheetField({
	defaultSpreadsheetUrl,
	error,
	onChange,
	value,
}: TextFieldProps & { defaultSpreadsheetUrl: string }) {
	return (
		<div className="space-y-1.5">
			<Label htmlFor="sheet-spreadsheet">스프레드시트</Label>
			<Input
				aria-describedby="sheet-spreadsheet-hint sheet-spreadsheet-error"
				aria-invalid={error ? true : undefined}
				autoComplete="off"
				id="sheet-spreadsheet"
				name="spreadsheet"
				onChange={(event) => onChange(event.target.value)}
				placeholder="https://docs.google.com/spreadsheets/d/…/edit"
				value={value}
			/>
			<p className="text-muted-foreground text-xs" id="sheet-spreadsheet-hint">
				주소(URL)를 그대로 붙여 넣거나 ID만 넣으세요. 비워 두면{" "}
				<a
					className="hover:text-foreground underline"
					href={defaultSpreadsheetUrl}
					rel="noreferrer"
					target="_blank"
				>
					기본 스프레드시트
					<span className="sr-only">(새 창)</span>
				</a>
				를 씁니다.
			</p>
			<FieldError id="sheet-spreadsheet-error" message={error} />
		</div>
	);
}

function SheetNameField({ error, onChange, value }: TextFieldProps) {
	return (
		<div className="space-y-1.5">
			<Label htmlFor="sheet-name">시트 탭 이름</Label>
			<Input
				aria-describedby="sheet-name-hint sheet-name-error"
				aria-invalid={error ? true : undefined}
				autoComplete="off"
				id="sheet-name"
				maxLength={MAX_SHEET_TITLE_LENGTH}
				name="sheetName"
				onChange={(event) => onChange(event.target.value)}
				placeholder="신청자목록"
				required
				value={value}
			/>
			<p className="text-muted-foreground text-xs" id="sheet-name-hint">
				응답은 이 탭의 시트 표(데이터 테이블)로 저장됩니다. 탭이 없으면 만들고,
				있으면 표로 바꾼 뒤 빠진 열만 오른쪽에 더합니다. 발행된 폼은 저장할 때
				바로 준비합니다.
			</p>
			<FieldError id="sheet-name-error" message={error} />
		</div>
	);
}

type SheetLocationForm = ReturnType<typeof useSheetLocationForm>["form"];

function FormActions({
	form,
	spreadsheetUrl,
}: {
	form: SheetLocationForm;
	spreadsheetUrl: string;
}) {
	return (
		<div className="flex flex-wrap items-center gap-3">
			<form.Subscribe selector={(state) => state.isSubmitting}>
				{(pending) => (
					<Button disabled={pending} type="submit">
						{pending && (
							<Loader2 aria-hidden className="h-4 w-4 animate-spin" />
						)}
						저장
					</Button>
				)}
			</form.Subscribe>
			<a
				className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm hover:underline"
				href={spreadsheetUrl}
				rel="noreferrer"
				target="_blank"
			>
				현재 스프레드시트 열기
				<ExternalLink aria-hidden className="h-3 w-3" />
				<span className="sr-only">(새 창)</span>
			</a>
		</div>
	);
}

/** 폼의 응답 시트 위치(스프레드시트 + 탭) 설정 */
export function SheetSettingsForm({ settings }: { settings: SheetSettings }) {
	const { form, feedback } = useSheetLocationForm(settings);
	const fieldErrors = feedback.kind === "failed" ? feedback.fieldErrors : {};
	return (
		<form
			className="max-w-xl min-w-0 space-y-5"
			onSubmit={(event) => {
				event.preventDefault();
				if (form.state.isSubmitting) {
					return;
				}
				void form.handleSubmit();
			}}
		>
			<div className="space-y-1">
				<h2 className="text-base font-semibold">응답 시트</h2>
				<p className="text-muted-foreground text-sm">
					신청 응답을 저장할 구글 스프레드시트와 탭을 정합니다.
				</p>
			</div>
			<form.Field name="spreadsheet">
				{(field) => (
					<SpreadsheetField
						defaultSpreadsheetUrl={settings.defaultSpreadsheetUrl}
						error={fieldErrors.spreadsheetId}
						onChange={field.handleChange}
						value={field.state.value}
					/>
				)}
			</form.Field>
			<form.Field name="sheetName">
				{(field) => (
					<SheetNameField
						error={fieldErrors.sheetName}
						onChange={field.handleChange}
						value={field.state.value}
					/>
				)}
			</form.Field>
			<ServiceAccountNote email={settings.serviceAccountEmail} />
			{settings.published && <MovedResponsesNote />}
			<SaveFeedback feedback={feedback} />
			<FormActions form={form} spreadsheetUrl={settings.spreadsheetUrl} />
		</form>
	);
}
