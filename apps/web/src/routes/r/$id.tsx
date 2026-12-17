import { VenueDirections } from "@jwc/ui-patterns/components/map-directions";
import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, getRouteApi, notFound } from "@tanstack/react-router";
import { useEffect } from "react";

import { recordDeviceSubmission } from "../../features/push/ui/device-submissions";
import { PublicMenuDrawer } from "../../features/push/ui/public-menu-drawer";
import { paymentStateOf } from "../../features/submissions/domain/submission-view";
import type { SubmissionPaymentState } from "../../features/submissions/domain/submission-view";
import { submissionViewQueryOptions } from "../../features/submissions/queries";
import { EditSubmissionButton } from "../../features/submissions/ui/edit-submission-button";
import { track } from "../../platform/analytics/client";
import { formatWon } from "../../platform/format";
import { pageMeta } from "../../platform/metadata";
import { DateTimeText } from "../../platform/ui/date-time-text";
import { PublicShell } from "../../platform/ui/public-shell";

export const Route = createFileRoute("/r/$id")({
	loader: async ({ context, params }) => {
		const result = await context.queryClient.query({
			...submissionViewQueryOptions(params.id),
			staleTime: 0,
		});
		if (!result.ok) {
			throw notFound();
		}
		return result.data;
	},
	head: () => ({
		meta: pageMeta({
			title: "신청 내역",
			description: "개인 신청 내역과 납부 안내를 확인하는 페이지입니다.",
		}),
	}),
	component: SubmissionPage,
});

/** 납입 상태 → 배지. 확인된 납입은 positive, 대기는 cautionary, 낼 돈이 없으면(면제) brand (색 + 점 + 글자) */
const PAYMENT_BADGE: Record<
	SubmissionPaymentState,
	{ label: string; tone: "positive" | "cautionary" | "brand" }
> = {
	paid: {
		label: "입금 확인",
		tone: "positive",
	},
	unpaid: {
		label: "입금 대기",
		tone: "cautionary",
	},
	free: {
		label: "회비 면제",
		tone: "brand",
	},
};

/** 답변 목록 (저장소에 저장된 뒤에만 이 화면에 온다) */
function AnswerList({
	items,
}: {
	items: readonly { label: string; value: string }[];
}) {
	return (
		<dl className="bg-card border-border divide-rule divide-y rounded-2xl border px-4 sm:px-5">
			{items.map((item) => (
				<div
					className="type-body2 flex flex-col gap-0.5 py-3.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
					key={item.label}
				>
					<dt className="text-muted-foreground shrink-0 sm:max-w-[45%]">
						{item.label}
					</dt>
					<dd className="min-w-0 font-medium [overflow-wrap:anywhere] whitespace-pre-line sm:text-right">
						{item.value}
					</dd>
				</div>
			))}
		</dl>
	);
}

const rootApi = getRouteApi("__root__");

function PaymentNotice({
	account,
	amount,
	exemption,
	payment,
}: {
	account: string | null;
	amount: number | null;
	exemption: string | null;
	payment: SubmissionPaymentState | null;
}) {
	return (
		<>
			{exemption && (
				<p className="bg-raised border-border type-body2 mt-4 rounded-2xl border p-5">
					회비 면제 대상({exemption})이에요. 따로 입금하지 않으셔도 됩니다.
				</p>
			)}
			{payment === "unpaid" && amount !== null && (
				<section className="bg-raised border-border type-body2 mt-4 rounded-2xl border p-5">
					<p className="flex flex-wrap items-baseline justify-between gap-2">
						<span className="text-muted-foreground">납부 금액</span>
						<strong className="text-lg font-bold tabular-nums">
							{formatWon(amount)}
						</strong>
					</p>
					{account && (
						<p className="mt-2 font-semibold [overflow-wrap:anywhere] tabular-nums">
							{account}
						</p>
					)}
				</section>
			)}
		</>
	);
}

function SubmissionPage() {
	const { id } = Route.useParams();
	const fallback = Route.useLoaderData();
	const { vapidPublicKey } = rootApi.useLoaderData();
	const { data: result } = useSuspenseQuery(submissionViewQueryOptions(id));
	const view = result.ok ? result.data : fallback;
	const payment = paymentStateOf(view);
	// 클라이언트에 화면이 표시된 시점의 분석 전송 및 기기 최근 신청 목록 동기화 (SSR 제외).
	useEffect(() => {
		track("submission_viewed");
		recordDeviceSubmission({ formTitle: view.formTitle, submissionId: id });
	}, [id, view.formTitle]);
	return (
		<PublicShell
			headerEnd={
				<PublicMenuDrawer
					currentSubmissionId={id}
					includePaymentNotice={payment === "unpaid"}
					vapidPublicKey={vapidPublicKey}
				/>
			}
		>
			<div className="mb-6 flex flex-wrap items-start justify-between gap-3">
				<div className="min-w-0">
					<p className="text-muted-foreground truncate text-sm font-semibold">
						{view.formTitle}
					</p>
					<h1 className="type-title2 mt-1 font-bold">신청 내역</h1>
					<p className="text-faint-foreground type-label2 mt-2 tabular-nums">
						신청일시 <DateTimeText value={view.submittedAt} />
					</p>
				</div>
				{payment && (
					<StatusBadge className="shrink-0" {...PAYMENT_BADGE[payment]} />
				)}
			</div>
			<AnswerList items={view.items} />
			{view.editSlug && (
				<EditSubmissionButton className="mt-4" submissionId={id} />
			)}
			<PaymentNotice
				account={view.account}
				amount={view.amount}
				exemption={view.exemption}
				payment={payment}
			/>
			<VenueDirections className="mt-4" variant="card" />
		</PublicShell>
	);
}
