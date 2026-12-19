import { toEditable } from "@jwc/form-builder/load";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { blankDefinition } from "@jwc/form-core/samples/blank";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { Button } from "@jwc/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useCallback, useState } from "react";

import { FormBuilder } from "../../../../../features/form-builder/ui/form-builder";
import type { CommandOutcome } from "../../../../../features/form-builder/ui/use-editor-session";
import {
	publishFormFn,
	saveDraftFn,
} from "../../../../../features/forms/functions/admin";
import type { getFormEditorFn } from "../../../../../features/forms/functions/admin";
import {
	formEditorQueryOptions,
	formQueryKeys,
} from "../../../../../features/forms/queries";

const RECOVERY_TITLE = "새 폼";

export const Route = createFileRoute("/admin/_console/forms/$formId/")({
	loader: async ({ context, params }) => {
		const result = await context.queryClient.query({
			...formEditorQueryOptions(params.formId),
			staleTime: 0,
		});
		if (!result.ok) {
			throw notFound();
		}
		return result.data;
	},
	/** 편집기는 초안을 첫 렌더에만 읽으므로, 들어올 때만 새로 읽는다 */
	shouldReload: ({ cause }) => cause === "enter",
	component: FormEditorPage,
});

/** 전송 문자열 → 편집 가능한 정의. JSON 문법이 깨진 경우만 따로 잡는다 */
function parseDraft(draftJson: string): FormDefinition | null {
	try {
		return toEditable(JSON.parse(draftJson));
	} catch (error) {
		if (error instanceof SyntaxError) {
			return null;
		}
		throw error;
	}
}

type LoaderData = Extract<
	Awaited<ReturnType<typeof getFormEditorFn>>,
	{ ok: true }
>["data"];

function invalidatePublishedForm(
	queryClient: ReturnType<typeof useQueryClient>,
	formId: string,
	slug: string,
) {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: formQueryKeys.detail(formId) }),
		queryClient.invalidateQueries({ queryKey: formQueryKeys.adminList() }),
		queryClient.invalidateQueries({ queryKey: formQueryKeys.openList() }),
		queryClient.invalidateQueries({ queryKey: formQueryKeys.publicForm(slug) }),
	]);
}

function useFormCommands(form: LoaderData) {
	const queryClient = useQueryClient();
	const saveMutation = useMutation({
		mutationFn: (definition: FormDefinition) =>
			saveDraftFn({
				data: { formId: form.id, draftJson: JSON.stringify(definition) },
			}),
	});
	const publishMutation = useMutation({
		mutationFn: () => publishFormFn({ data: { formId: form.id } }),
	});
	const onSave = useCallback(
		async (definition: FormDefinition): Promise<CommandOutcome> => {
			const result = await saveMutation.mutateAsync(definition);
			if (!result.ok) {
				return { ok: false, message: result.message };
			}
			await queryClient.invalidateQueries({
				queryKey: formQueryKeys.summary(form.id),
			});
			return {
				ok: true,
				message: result.data.valid
					? "초안을 저장했습니다."
					: "초안을 저장했습니다. 오류를 고쳐야 발행할 수 있습니다.",
			};
		},
		[form.id, queryClient, saveMutation],
	);
	const onPublish = useCallback(async (): Promise<CommandOutcome> => {
		const result = await publishMutation.mutateAsync();
		await invalidatePublishedForm(queryClient, form.id, form.slug);
		return result.ok
			? {
					ok: true,
					message: `버전 ${result.data}을(를) 발행했습니다. 시트 탭 "${form.sheetName}"이 준비되었습니다.`,
				}
			: { ok: false, message: result.message };
	}, [form.id, form.sheetName, form.slug, publishMutation, queryClient]);
	return { onSave, onPublish };
}

/**
 * 폼 정의 편집기. 정의는 컴포넌트로 편집하고, 서버와는 직렬화된 정의만 주고받는다.
 * 서버(parseFormDefinition)는 여전히 최종 판정자이며 클라이언트 검증은 즉시 피드백용이다.
 */
function FormEditorPage() {
	const form = Route.useLoaderData();
	// 저장된 초안은 첫 렌더에 한 번만 읽는다. 손상되어 null이면 "빈 폼으로 시작"으로만 채운다
	const [start, setStart] = useState<FormDefinition | null>(() =>
		parseDraft(form.draftJson),
	);
	const { onSave, onPublish } = useFormCommands(form);

	return (
		<div>
			{start ? (
				<FormBuilder
					initial={start}
					lockedFieldIds={form.publishedFieldIds}
					onPublish={onPublish}
					onSave={onSave}
				/>
			) : (
				<Callout
					className="p-4"
					role="alert"
					title="저장된 초안의 구조가 손상되어 편집기로 열 수 없습니다."
					tone="danger"
				>
					<p className="text-muted-foreground text-sm">
						빈 폼으로 다시 시작할 수 있습니다. 저장하기 전까지 기존 초안은
						바뀌지 않습니다.
					</p>
					<Button
						onClick={() => setStart(blankDefinition(RECOVERY_TITLE))}
						variant="outline"
					>
						빈 폼으로 시작
					</Button>
				</Callout>
			)}
		</div>
	);
}
