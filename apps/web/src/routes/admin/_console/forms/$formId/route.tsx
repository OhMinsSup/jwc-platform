import { CopyButton } from "@jwc/ui-patterns/components/copy-button";
import { PageHeader } from "@jwc/ui-patterns/components/page-header";
import { Button } from "@jwc/ui/components/button";
import {
	useMutation,
	useQueryClient,
	useSuspenseQuery,
} from "@tanstack/react-query";
import {
	createFileRoute,
	Link,
	notFound,
	Outlet,
} from "@tanstack/react-router";
import { ChevronRight, ExternalLink, Loader2, Sheet } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

import { setFormStatusFn } from "../../../../../features/forms/functions/admin";
import type { getFormSummaryFn } from "../../../../../features/forms/functions/admin";
import {
	formQueryKeys,
	formSummaryQueryOptions,
} from "../../../../../features/forms/queries";
import { FormStatusBadge } from "../../../../../features/forms/ui/form-status-badge";
import { FormTabs } from "../../../../../features/forms/ui/form-tabs";
import { ListingBadge } from "../../../../../features/forms/ui/listing-section";
import { BRAND_NAME } from "../../../../../platform/brand";
import { formPath } from "../../../../../platform/search";

/** 폼 안의 모든 화면(편집/미리보기/응답)이 공유하는 머리: 위치, 상태, 폼 단위 동작, 탭 */
export const Route = createFileRoute("/admin/_console/forms/$formId")({
	loader: async ({ context, params }) => {
		const result = await context.queryClient.query({
			...formSummaryQueryOptions(params.formId),
			staleTime: 0,
		});
		if (!result.ok) {
			throw notFound();
		}
		return result.data;
	},
	head: ({ loaderData }) => ({
		meta: [{ title: `${loaderData?.title ?? "폼"} · ${BRAND_NAME}` }],
	}),
	component: FormLayout,
});

type Summary = Extract<
	Awaited<ReturnType<typeof getFormSummaryFn>>,
	{ ok: true }
>["data"];

function Breadcrumb({ title }: { title: string }) {
	return (
		<nav aria-label="현재 위치">
			<ol className="text-muted-foreground flex min-w-0 items-center gap-1 text-sm">
				<li className="shrink-0">
					<Link className="hover:text-foreground" to="/admin">
						폼
					</Link>
				</li>
				<ChevronRight aria-hidden className="h-3.5 w-3.5 shrink-0" />
				<li
					aria-current="page"
					className="text-foreground min-w-0 truncate sm:max-w-64"
				>
					{title}
				</li>
			</ol>
		</nav>
	);
}

function invalidateFormState(
	queryClient: ReturnType<typeof useQueryClient>,
	form: Pick<Summary, "id" | "slug">,
) {
	return Promise.all([
		queryClient.invalidateQueries({ queryKey: formQueryKeys.summary(form.id) }),
		queryClient.invalidateQueries({ queryKey: formQueryKeys.adminList() }),
		queryClient.invalidateQueries({ queryKey: formQueryKeys.openList() }),
		queryClient.invalidateQueries({
			queryKey: formQueryKeys.publicForm(form.slug),
		}),
	]);
}

/** 접수 열기/마감. React 19 useOptimistic + async useTransition으로 즉시 반영하고 실패 시 되돌린다 */
function StatusToggle({ form }: { form: Summary }) {
	const queryClient = useQueryClient();
	const [error, setError] = useState<string | null>(null);
	const [pending, startTransition] = useTransition();
	const [optimisticStatus, setOptimisticStatus] = useOptimistic(form.status);
	const next = optimisticStatus === "open" ? "closed" : "open";
	const mutation = useMutation({
		mutationFn: (status: "open" | "closed") =>
			setFormStatusFn({ data: { formId: form.id, status } }),
	});
	const toggle = () => {
		startTransition(async () => {
			setOptimisticStatus(next);
			try {
				const result = await mutation.mutateAsync(next);
				setError(result.ok ? null : result.message);
				await invalidateFormState(queryClient, form);
			} catch {
				setError("접수 상태를 바꾸지 못했습니다. 잠시 후 다시 시도해주세요.");
			}
		});
	};
	return (
		<>
			<Button
				disabled={pending}
				onClick={toggle}
				size="sm"
				variant={next === "closed" ? "outline" : "default"}
			>
				{pending && <Loader2 aria-hidden className="h-4 w-4 animate-spin" />}
				{next === "closed" ? "접수 마감하기" : "접수 다시 열기"}
			</Button>
			{error && (
				<p className="text-destructive w-full text-sm" role="alert">
					{error}
				</p>
			)}
		</>
	);
}

function PublicLink({ slug }: { slug: string }) {
	const path = formPath(slug);
	const origin = typeof window === "undefined" ? "" : window.location.origin;
	return (
		<span className="inline-flex max-w-full min-w-0 items-center gap-1">
			<a
				className="hover:text-foreground truncate hover:underline"
				href={path}
				rel="noreferrer"
				target="_blank"
			>
				{path}
				<span className="sr-only">(신청 화면, 새 창)</span>
			</a>
			<CopyButton label="신청 링크 복사" text={`${origin}${path}`} />
		</span>
	);
}

function FormLayout() {
	const { formId } = Route.useParams();
	const fallback = Route.useLoaderData();
	const { data: result } = useSuspenseQuery(formSummaryQueryOptions(formId));
	const form = result.ok ? result.data : fallback;
	return (
		<div className="space-y-6">
			<PageHeader
				actions={
					<>
						<Button
							render={
								// oxlint-disable-next-line jsx-a11y/control-has-associated-label -- 글자("응답 시트")는 Button 자식으로 이 a 안에 렌더된다(render 병합)
								<a
									href={form.spreadsheetUrl}
									rel="noreferrer"
									target="_blank"
								/>
							}
							size="sm"
							variant="outline"
						>
							<Sheet aria-hidden className="h-4 w-4" />
							응답 시트
							<ExternalLink aria-hidden className="h-3 w-3 opacity-60" />
							<span className="sr-only">(새 창)</span>
						</Button>
						{form.published && <StatusToggle form={form} />}
					</>
				}
				description={
					<span className="flex flex-wrap items-center gap-x-3 gap-y-1">
						<FormStatusBadge status={form.status} />
						<ListingBadge listed={form.listed} />
						<PublicLink slug={form.slug} />
					</span>
				}
				eyebrow={<Breadcrumb title={form.title} />}
				title={form.title}
			>
				<FormTabs formId={form.id} published={form.published} />
			</PageHeader>
			<Outlet />
		</div>
	);
}
