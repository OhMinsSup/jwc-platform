import { presentationModeOf } from "@jwc/form-core/definition/definition";
import { CenteredMessage } from "@jwc/ui-patterns/components/centered-message";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	getRouteApi,
	notFound,
	useNavigate,
} from "@tanstack/react-router";
import { useEffect } from "react";
import { z } from "zod";

import { FormRunner } from "../../../features/form-engine/form-runner";
import {
	stepFromSearch,
	stepLabel,
	stepToSearch,
} from "../../../features/form-engine/steps";
import { publicFormQueryOptions } from "../../../features/forms/queries";
import { track } from "../../../platform/analytics/client";
import { pageMeta } from "../../../platform/metadata";
import {
	formPath,
	indexableHead,
	siteOriginFrom,
} from "../../../platform/search";
import {
	formStructuredData,
	jsonLdScript,
} from "../../../platform/structured-data";
import { PublicShell } from "../../../platform/ui/public-shell";

export const Route = createFileRoute("/f/$slug/")({
	validateSearch: z.object({ step: z.string().max(40).optional() }),
	loader: async ({ context, params }) => {
		const result = await context.queryClient.query(
			publicFormQueryOptions(params.slug),
		);
		if (!result.ok) {
			throw notFound();
		}
		return result.data;
	},
	head: ({ matches, loaderData }) => {
		const meta = pageMeta({
			title: loaderData?.definition.title ?? "신청서",
			description: loaderData?.definition.description,
		});
		// 접수 중이고 목록에 보이는 폼만 검색에 노출한다. 마감·접수 전·링크 전용 폼은 root의 noindex를 따른다
		if (!(loaderData?.accepting && loaderData.listed)) {
			return { meta };
		}
		const origin = siteOriginFrom(matches);
		const search = indexableHead(origin, formPath(loaderData.slug));
		const form = {
			slug: loaderData.slug,
			title: loaderData.definition.title,
			description: loaderData.definition.description ?? "",
		};
		return {
			meta: [...meta, ...search.meta],
			links: search.links,
			scripts: origin ? [jsonLdScript(formStructuredData(origin, form))] : [],
		};
	},
	component: FormPage,
});

const rootApi = getRouteApi("__root__");

function useFormViewTracking(
	slug: string,
	mode: "chat" | "form",
	label: string | number,
	stepCount: number,
) {
	// 화면 노출을 외부 분석 도구에 전송한다. 로더에서는 SSR·미리 불러오기도 실행된다.
	useEffect(() => {
		track("form_viewed", { formSlug: slug, mode });
	}, [slug, mode]);
	// 단계형 폼의 직접 접속·뒤로 가기로 표시된 단계를 기록한다 (채팅 모드는 문항별 퍼널로 추적).
	useEffect(() => {
		if (mode === "chat") {
			return;
		}
		track("form_step_viewed", {
			formSlug: slug,
			mode,
			step: label,
			stepCount,
		});
	}, [slug, mode, label, stepCount]);
}

function useResolvedPublicForm() {
	const { slug: routeSlug } = Route.useParams();
	const fallback = Route.useLoaderData();
	const { data: queryResult } = useSuspenseQuery(
		publicFormQueryOptions(routeSlug),
	);
	return queryResult.ok ? queryResult.data : fallback;
}

function FormPage() {
	const { slug, accepting, definition } = useResolvedPublicForm();
	const { turnstileSiteKey, vapidPublicKey } = rootApi.useLoaderData();
	const { step } = Route.useSearch();
	const navigate = useNavigate({ from: Route.fullPath });
	const current = stepFromSearch(definition, step);
	const isChat = presentationModeOf(definition) === "chat";
	useFormViewTracking(
		slug,
		isChat ? "chat" : "form",
		stepLabel(definition, current),
		definition.pages.length,
	);
	if (!accepting) {
		return (
			<CenteredMessage
				description="접수 기간이 아니거나 마감되었습니다."
				title={definition.title}
			/>
		);
	}
	return (
		// 신청서 화면은 폼에만 집중하도록 서비스 머리 줄을 두지 않는다
		<PublicShell
			compact={isChat}
			header={false}
			width={isChat ? "max-w-3xl" : "max-w-2xl"}
		>
			{!isChat && (
				<h1 className="text-muted-foreground mb-4 text-sm font-semibold">
					{definition.title}
				</h1>
			)}
			<FormRunner
				asHeading={isChat}
				definition={definition}
				onStepChange={(next) => {
					void navigate({ search: { step: stepToSearch(next) } });
					window.scrollTo({ top: 0 });
				}}
				slug={slug}
				step={current}
				turnstileSiteKey={turnstileSiteKey}
				vapidPublicKey={vapidPublicKey}
			/>
		</PublicShell>
	);
}
