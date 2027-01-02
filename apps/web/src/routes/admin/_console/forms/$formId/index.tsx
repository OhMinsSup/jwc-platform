import { toEditable } from "@jwc/form-builder/load";
import type { FormDefinition } from "@jwc/form-core/definition/definition";
import { blankDefinition } from "@jwc/form-core/samples/blank";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { Button } from "@jwc/ui/components/button";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useRef, useState } from "react";

import { FormBuilder } from "../../../../../features/form-builder/ui/form-builder";
import type {
	CommandOutcome,
	DraftServer,
} from "../../../../../features/form-builder/ui/use-editor-session";
import {
	getFormSummaryFn,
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

function failureOf(result: { code: string; message: string }): CommandOutcome {
	return {
		ok: false,
		message: result.message,
		stale: result.code === "stale_draft",
	};
}

/** 초안 저장. 이 화면이 바탕으로 삼은 초안 번호를 함께 들고 있는다 */
function useDraftStore(form: LoaderData) {
	const queryClient = useQueryClient();
	const revisionRef = useRef(form.draftRevision);
	const store = async (
		definition: FormDefinition,
		revision: number,
	): Promise<CommandOutcome> => {
		const result = await saveDraftFn({
			data: {
				formId: form.id,
				draftJson: JSON.stringify(definition),
				revision,
			},
		});
		if (!result.ok) {
			return failureOf(result);
		}
		revisionRef.current = result.data.revision;
		await queryClient.invalidateQueries({
			queryKey: formQueryKeys.summary(form.id),
		});
		return {
			ok: true,
			message: result.data.valid
				? "초안을 저장했습니다."
				: "초안을 저장했습니다. 오류를 고쳐야 발행할 수 있습니다.",
		};
	};
	return { revisionRef, store };
}

function useFormCommands(form: LoaderData): Omit<DraftServer, "onReload"> {
	const queryClient = useQueryClient();
	const { revisionRef, store } = useDraftStore(form);
	const onOverwrite = async (
		definition: FormDefinition,
	): Promise<CommandOutcome> => {
		const latest = await getFormSummaryFn({ data: { formId: form.id } });
		return latest.ok
			? await store(definition, latest.data.draftRevision)
			: failureOf(latest);
	};
	const onPublish = async (): Promise<CommandOutcome> => {
		const result = await publishFormFn({
			data: { formId: form.id, revision: revisionRef.current },
		});
		await invalidatePublishedForm(queryClient, form.id, form.slug);
		return result.ok
			? {
					ok: true,
					message: `버전 ${result.data}을(를) 발행했습니다. 시트 탭 "${form.sheetName}"이 준비되었습니다.`,
				}
			: failureOf(result);
	};
	return {
		onOverwrite,
		onPublish,
		onSave: (definition) => store(definition, revisionRef.current),
	};
}

/**
 * 폼 정의 편집기. 정의는 컴포넌트로 편집하고, 서버와는 직렬화된 정의만 주고받는다.
 * 서버(parseFormDefinition)가 최종 판정자이며 클라이언트 검증은 즉시 피드백용이다.
 */
function FormEditorPage() {
	const entered = Route.useLoaderData();
	const queryClient = useQueryClient();
	const [opened, setOpened] = useState({ form: entered, turn: 0 });
	const onReload = async (): Promise<CommandOutcome> => {
		const result = await queryClient.query({
			...formEditorQueryOptions(entered.id),
			staleTime: 0,
		});
		if (!result.ok) {
			return failureOf(result);
		}
		await queryClient.invalidateQueries({
			queryKey: formQueryKeys.summary(entered.id),
		});
		setOpened(({ turn }) => ({ form: result.data, turn: turn + 1 }));
		return { ok: true, message: "최신 초안을 불러왔습니다." };
	};
	return (
		<FormEditor form={opened.form} key={opened.turn} onReload={onReload} />
	);
}

function FormEditor({
	form,
	onReload,
}: Pick<DraftServer, "onReload"> & { form: LoaderData }) {
	// 저장된 초안은 첫 렌더에 한 번만 읽는다. 손상되어 null이면 "빈 폼으로 시작"으로만 채운다
	const [start, setStart] = useState<FormDefinition | null>(() =>
		parseDraft(form.draftJson),
	);
	const commands = useFormCommands(form);

	return (
		<div>
			{start ? (
				<FormBuilder
					{...commands}
					initial={start}
					onReload={onReload}
					publishedFieldIds={form.publishedFieldIds}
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
