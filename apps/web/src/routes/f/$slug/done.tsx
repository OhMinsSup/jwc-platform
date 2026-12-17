import { VenueDirections } from "@jwc/ui-patterns/components/map-directions";
import { Button } from "@jwc/ui/components/button";
import { createFileRoute, getRouteApi, Link } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import { z } from "zod";

import { DevicePushCard } from "../../../features/push/ui/device-push-card";
import { pageMeta } from "../../../platform/metadata";
import { PublicShell } from "../../../platform/ui/public-shell";

export const Route = createFileRoute("/f/$slug/done")({
	validateSearch: z.object({
		id: z.string().max(40),
		updated: z.boolean().optional(),
	}),
	head: () => ({
		meta: pageMeta({
			title: "신청 완료",
			description:
				"신청이 완료되었습니다. 신청 내역에서 접수 내용을 확인하세요.",
		}),
	}),
	component: DonePage,
});

const rootApi = getRouteApi("__root__");
const VALID_SUBMISSION_ID = /^[A-Za-z0-9_-]{8,40}$/u;

/** 완료 화면: 가운데 큰 제목 하나 + 다음 할 일(신청 내역 보기) 한 개. 초록은 "완료" 상태에만 쓴다 */
function DonePage() {
	const { id, updated } = Route.useSearch();
	const { vapidPublicKey } = rootApi.useLoaderData();
	const hasValidId = VALID_SUBMISSION_ID.test(id);
	return (
		<PublicShell>
			<div className="flex flex-col items-center py-16 text-center sm:py-24">
				<CircleCheck aria-hidden className="text-success size-12" />
				<h1 className="type-title2 sm:type-display2 mt-6 font-bold text-balance">
					{updated ? "신청 내용이 수정되었습니다" : "신청이 완료되었습니다"}
				</h1>
				<p className="text-muted-foreground type-body1 mt-3">
					입력하신 연락처로 안내 문자가 발송됩니다.
				</p>
				{hasValidId && (
					<Button
						className="mt-10 px-6"
						render={<Link params={{ id }} to="/r/$id" />}
						size="lg"
					>
						신청 내역 보기
					</Button>
				)}
				{hasValidId && (
					<DevicePushCard
						className="mt-8 w-full max-w-md"
						submissionId={id}
						vapidPublicKey={vapidPublicKey}
					/>
				)}
				<VenueDirections className="mt-4 w-full max-w-md" variant="card" />
			</div>
		</PublicShell>
	);
}
