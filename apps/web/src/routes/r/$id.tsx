import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect } from "react";

import { getSubmissionViewFn } from "../../features/submissions/functions";
import { track } from "../../platform/analytics/client";
import { pageMeta } from "../../platform/metadata";
import { DateTimeText } from "../../platform/ui/date-time-text";
import { PublicShell } from "../../platform/ui/public-shell";

export const Route = createFileRoute("/r/$id")({
	loader: async ({ params }) => {
		const result = await getSubmissionViewFn({ data: { id: params.id } });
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
const PAYMENT_BADGE = {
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
} as const;

type PaymentState = keyof typeof PAYMENT_BADGE;

/** 회비 설정이 없으면 null. 0원(면제)은 입금을 기다리지 않는다 */
function paymentStateOf(view: {
	amount: number | null;
	paid: boolean;
}): PaymentState | null {
	if (view.amount === null) {
		return null;
	}
	if (view.amount === 0) {
		return "free";
	}
	return view.paid ? "paid" : "unpaid";
}

/** 답변 목록 (저장소에 저장된 뒤에만 이 화면에 온다) */
function AnswerList({
	items,
}: {
	items: readonly { label: string; value: string }[];
}) {
	return (
		<dl className="bg-card border-border divide-rule divide-y rounded-2xl border px-5">
			{items.map((item) => (
				<div
					className="type-body2 flex justify-between gap-4 py-3.5"
					key={item.label}
				>
					<dt className="text-muted-foreground">{item.label}</dt>
					<dd className="text-right font-medium whitespace-pre-line">
						{item.value}
					</dd>
				</div>
			))}
		</dl>
	);
}

function SubmissionPage() {
	const view = Route.useLoaderData();
	const payment = paymentStateOf(view);
	// 클라이언트에 화면이 표시된 시점의 분석 전송 (SSR·로더 미리 불러오기는 제외).
	useEffect(() => {
		track("submission_viewed");
	}, []);
	return (
		<PublicShell>
			<div className="mb-6 flex items-start justify-between gap-4">
				<div>
					<p className="text-muted-foreground text-sm font-semibold">
						{view.formTitle}
					</p>
					<h1 className="type-title2 mt-1 font-bold">신청 내역</h1>
					<p className="text-faint-foreground type-label2 mt-2 tabular-nums">
						신청일시 <DateTimeText value={view.submittedAt} />
					</p>
				</div>
				{payment && <StatusBadge {...PAYMENT_BADGE[payment]} />}
			</div>

			<AnswerList items={view.items} />

			{view.exemption && (
				<p className="bg-raised border-border type-body2 mt-4 rounded-2xl border p-5">
					회비 면제 대상({view.exemption})이에요. 따로 입금하지 않으셔도 됩니다.
				</p>
			)}

			{payment === "unpaid" && view.amount !== null && (
				<section className="bg-raised border-border type-body2 mt-4 rounded-2xl border p-5">
					<p className="flex items-baseline justify-between">
						<span className="text-muted-foreground">납부 금액</span>
						<strong className="text-lg font-bold tabular-nums">
							{view.amount.toLocaleString("ko-KR")}원
						</strong>
					</p>
					{view.account && (
						<p className="mt-2 font-semibold tabular-nums">{view.account}</p>
					)}
				</section>
			)}
		</PublicShell>
	);
}
