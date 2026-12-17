import { EmptyState } from "@jwc/ui-patterns/components/empty-state";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { ArrowRight, CalendarX, ReceiptText } from "lucide-react";

import type { listOpenFormsFn } from "../features/forms/functions/public";
import { openFormsQueryOptions } from "../features/forms/queries";
import { PublicMenuDrawer } from "../features/submissions/ui/public-menu-drawer";
import { pageMeta } from "../platform/metadata";
import { HOME_PATH, indexableHead, siteOriginFrom } from "../platform/search";
import { homeStructuredData, jsonLdScript } from "../platform/structured-data";
import { PublicShell } from "../platform/ui/public-shell";

/** 설명 메타·공유 미리보기·구조화 데이터가 함께 쓰는 문장. 홈은 검색에 노출한다 */
const HOME_TITLE = "신청서 목록";
const HOME_DESCRIPTION =
	"지금 접수 중인 신청서를 모았습니다. 신청서를 골라 신청하면 신청 내역과 안내를 문자로 보내드립니다.";
const LIST_HEADING_ID = "open-forms-heading";

export const Route = createFileRoute("/")({
	loader: ({ context }) =>
		context.queryClient.query({ ...openFormsQueryOptions(), staleTime: 0 }),
	head: ({ matches, loaderData }) => {
		const origin = siteOriginFrom(matches);
		const search = indexableHead(origin, HOME_PATH);
		const page = { title: HOME_TITLE, description: HOME_DESCRIPTION };
		return {
			meta: [...pageMeta(page), ...search.meta],
			links: search.links,
			scripts:
				origin && loaderData
					? [jsonLdScript(homeStructuredData(origin, page, loaderData))]
					: [],
		};
	},
	component: HomePage,
});

type OpenForm = Awaited<ReturnType<typeof listOpenFormsFn>>[number];

/**
 * 공개 첫 화면: 짧은 소개 → "접수 중인 신청서" 목록. 목록이 첫 화면 안에 보이도록 소개는 낮게 둔다.
 * 개수는 실제 목록 길이에서만 나온다.
 */
const rootApi = getRouteApi("__root__");

function HomePage() {
	const { data: forms } = useSuspenseQuery(openFormsQueryOptions());
	const { vapidPublicKey } = rootApi.useLoaderData();
	return (
		<PublicShell
			headerEnd={<PublicMenuDrawer vapidPublicKey={vapidPublicKey} />}
			width="max-w-3xl"
		>
			<Intro />
			<section aria-labelledby={LIST_HEADING_ID} className="mt-10 sm:mt-14">
				<div className="mb-3 flex items-baseline justify-between px-1">
					<h2 className="type-body2 font-semibold" id={LIST_HEADING_ID}>
						접수 중인 신청서
					</h2>
					<span className="text-faint-foreground type-label2 tabular-nums">
						{forms.length}개
					</span>
				</div>
				{forms.length === 0 ? (
					<EmptyState
						description="새 행사가 열리면 여기에 보입니다."
						icon={CalendarX}
						title="지금 접수 중인 신청서가 없습니다"
					/>
				) : (
					<ul className="grid gap-3">
						{forms.map((form) => (
							<FormCard form={form} key={form.slug} />
						))}
					</ul>
				)}
			</section>
		</PublicShell>
	);
}

function Intro() {
	return (
		<section className="flex flex-col items-center pt-6 text-center sm:pt-12">
			<h1 className="type-title1 sm:type-display2 font-bold text-balance">
				신청은 여기에서
			</h1>
			<p className="text-muted-foreground type-body1-reading sm:type-headline1 mt-3 max-w-md text-pretty sm:mt-4">
				접수 중인 신청서를 골라 신청하세요. 신청 내역과 안내는 문자로
				보내드립니다.
			</p>
			<Link
				className="text-muted-foreground hover:text-foreground hover:bg-muted focus-visible:ring-ring-halo type-label1 mt-5 inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors focus-visible:ring-3 focus-visible:outline-none"
				to="/me"
			>
				<ReceiptText aria-hidden className="size-4" />
				이미 신청했다면 내 신청 내역 보기
			</Link>
		</section>
	);
}

/**
 * 카드 전체가 눌리는 자리. 링크는 제목 하나에만 두고 after로 카드 전체를 덮는다
 * (화면 낭독기에는 "제목" 링크 하나로 읽힌다). "신청하기"는 보이는 단서일 뿐이라 숨긴다.
 * 설명은 날짜·장소를 복사할 수 있도록 덮개 위(relative z-10)에 둔다. 설명 위를 누르면 이동하지 않는다.
 */
function FormCard({ form }: { form: OpenForm }) {
	return (
		<li className="group bg-card border-border hover:border-border-strong hover:shadow-elev-xs relative flex flex-col gap-4 rounded-2xl border p-5 transition-all sm:flex-row sm:items-center sm:justify-between sm:p-6">
			<div className="min-w-0">
				<h3 className="type-headline1 font-bold">
					<Link
						className="focus-visible:after:ring-ring after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2"
						params={{ slug: form.slug }}
						to="/f/$slug"
					>
						{form.title}
					</Link>
				</h3>
				{form.description && (
					<p className="text-muted-foreground type-body2 relative z-10 mt-1 line-clamp-2">
						{form.description}
					</p>
				)}
			</div>
			<span
				aria-hidden
				className="bg-primary group-hover:bg-primary-strong text-primary-foreground type-body2 inline-flex h-10 shrink-0 items-center gap-1.5 self-start rounded-xl px-4 font-semibold transition-colors sm:self-auto"
			>
				신청하기
				<ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
			</span>
		</li>
	);
}
