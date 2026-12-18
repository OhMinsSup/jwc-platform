import { paymentStateOf } from "@jwc/form-core/payment";
import { ChatReceiptView } from "@jwc/ui-patterns/chat/chat-receipt-view";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
	createFileRoute,
	getRouteApi,
	notFound,
	useNavigate,
} from "@tanstack/react-router";
import { useEffect, useState } from "react";

import {
	EditSubmissionButton,
	useLoadSubmissionToDraft,
} from "../../features/form-engine/edit-submission-button";
import { DevicePushSection } from "../../features/push/ui/device-push-section";
import { submissionViewQueryOptions } from "../../features/submissions/queries";
import {
	recordDeviceSubmission,
	useDeviceSubmissions,
} from "../../features/submissions/ui/device-submissions";
import { SubmissionLookupDialog } from "../../features/submissions/ui/lookup-form";
import { track } from "../../platform/analytics/client";
import { BRAND_GITHUB_URL, BRAND_NAME } from "../../platform/brand";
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

const rootApi = getRouteApi("__root__");

function useReceiptNavigation(formSlug: string) {
	const navigate = useNavigate();
	return {
		handleGoForm: () => {
			navigate({ params: { slug: formSlug }, to: "/f/$slug" }).catch(
				() => false,
			);
		},
		handleGoHome: () => {
			navigate({ to: "/" }).catch(() => false);
		},
		handleSelectSubmission: (submissionId: string) => {
			navigate({ params: { id: submissionId }, to: "/r/$id" }).catch(
				() => false,
			);
		},
	};
}

function useSyncReceiptDevice(id: string, formSlug: string, formTitle: string) {
	// 클라이언트에 화면이 표시된 시점의 분석 전송 및 기기 최근 신청 목록 동기화 (SSR 제외).
	useEffect(() => {
		track("submission_viewed");
		recordDeviceSubmission({ formSlug, formTitle, submissionId: id });
	}, [id, formSlug, formTitle]);
}

function buildPushIds(
	currentId: string,
	submissions: readonly { submissionId: string }[],
): string[] {
	return [
		currentId,
		...submissions
			.map((item) => item.submissionId)
			.filter((subId) => subId !== currentId),
	];
}

function renderPushSection(
	vapidPublicKey: string | null,
	id: string,
	submissions: readonly { submissionId: string }[],
	unpaid: boolean,
) {
	return vapidPublicKey ? (
		<DevicePushSection
			includePaymentNotice={unpaid}
			targetSubmissionIds={buildPushIds(id, submissions)}
			vapidPublicKey={vapidPublicKey}
		/>
	) : null;
}

function SubmissionPage() {
	const { id } = Route.useParams();
	const fallback = Route.useLoaderData();
	const { turnstileSiteKey, vapidPublicKey } = rootApi.useLoaderData();
	const { data: result } = useSuspenseQuery(submissionViewQueryOptions(id));
	const view = result.ok ? result.data : fallback;
	const submissions = useDeviceSubmissions();
	const loadToDraft = useLoadSubmissionToDraft();
	const nav = useReceiptNavigation(view.formSlug);
	const [lookupOpen, setLookupOpen] = useState(false);

	useSyncReceiptDevice(id, view.formSlug, view.formTitle);
	const unpaid =
		view.amount !== null && paymentStateOf(view.amount, view.paid) === "unpaid";

	return (
		<PublicShell compact header={false} width="max-w-3xl">
			<ChatReceiptView
				account={view.account}
				amount={view.amount}
				assistantName={view.assistantName ?? BRAND_NAME}
				currentSubmissionId={id}
				editAction={
					view.editSlug ? <EditSubmissionButton submissionId={id} /> : undefined
				}
				exemption={view.exemption}
				formTitle={view.formTitle}
				githubUrl={BRAND_GITHUB_URL}
				items={view.items}
				onGoForm={nav.handleGoForm}
				onGoHome={nav.handleGoHome}
				onOpenLookup={() => setLookupOpen(true)}
				onSelectSubmission={nav.handleSelectSubmission}
				paid={view.paid}
				pushSection={renderPushSection(vapidPublicKey, id, submissions, unpaid)}
				submissions={submissions}
				submittedAt={<DateTimeText value={view.submittedAt} />}
			/>
			<SubmissionLookupDialog
				onEditSubmission={(item) => loadToDraft(item.submissionId)}
				onOpenChange={setLookupOpen}
				open={lookupOpen}
				turnstileSiteKey={turnstileSiteKey}
			/>
		</PublicShell>
	);
}
