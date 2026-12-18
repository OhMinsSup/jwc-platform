import { Button } from "@jwc/ui/components/button";
import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { Smartphone } from "lucide-react";
import { useState } from "react";

import { useLoadSubmissionToDraft } from "../features/form-engine/edit-submission-button";
import { DeviceSubmissionList } from "../features/submissions/ui/device-submission-list";
import { SubmissionLookupDialog } from "../features/submissions/ui/lookup-form";
import { pageMeta } from "../platform/metadata";
import { PublicShell } from "../platform/ui/public-shell";

export const Route = createFileRoute("/me")({
	head: () => ({
		meta: pageMeta({
			title: "내 신청 내역",
			description:
				"이 기기에서 신청한 내역을 보거나, 이름과 휴대폰 번호 인증으로 다른 기기 신청 내역을 바로 불러옵니다.",
		}),
	}),
	component: MySubmissionsPage,
});

const rootApi = getRouteApi("__root__");
const DEVICE_HEADING_ID = "device-submissions-heading";
const LOOKUP_HEADING_ID = "submission-lookup-heading";

function OtherDeviceLookupCard({ onOpen }: { onOpen: () => void }) {
	return (
		<section
			aria-labelledby={LOOKUP_HEADING_ID}
			className="bg-card border-border mt-8 flex flex-col gap-4 rounded-2xl border p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
		>
			<div className="min-w-0">
				<h2 className="type-headline2 font-semibold" id={LOOKUP_HEADING_ID}>
					다른 기기에서 신청했나요?
				</h2>
				<p className="text-muted-foreground type-label1 mt-1">
					이름과 휴대폰 번호 인증 후 기존 신청 내역을 바로 불러와 수정할 수
					있어요.
				</p>
			</div>
			<Button
				className="shrink-0"
				onClick={onOpen}
				size="lg"
				type="button"
				variant="outline"
			>
				<Smartphone aria-hidden className="size-4" />
				신청 내역 불러오기
			</Button>
		</section>
	);
}

/**
 * 내 신청 내역: ① 이 기기(브라우저)에 남은 신청 내역은 바로 채팅방으로 열고,
 * ② 다른 기기에서 신청했다면 팝업에서 SMS 6자리 인증번호로 본인 확인 뒤 데이터를 불러와 동기화·수정한다.
 */
function MySubmissionsPage() {
	const { turnstileSiteKey } = rootApi.useLoaderData();
	const [lookupOpen, setLookupOpen] = useState(false);
	const loadToDraft = useLoadSubmissionToDraft();

	return (
		<PublicShell>
			<h1 className="type-title2 font-bold">내 신청 내역</h1>
			<p className="text-muted-foreground type-body2 mt-2">
				작성한 신청서를 채팅방처럼 다시 보고, 접수 중이면 바로 수정할 수
				있습니다.
			</p>
			<section aria-labelledby={DEVICE_HEADING_ID} className="mt-8">
				<h2
					className="type-body2 mb-3 px-1 font-semibold"
					id={DEVICE_HEADING_ID}
				>
					내 신청서 목록
				</h2>
				<DeviceSubmissionList />
			</section>
			<OtherDeviceLookupCard onOpen={() => setLookupOpen(true)} />
			<SubmissionLookupDialog
				onEditSubmission={(item) => loadToDraft(item.submissionId)}
				onOpenChange={setLookupOpen}
				open={lookupOpen}
				turnstileSiteKey={turnstileSiteKey}
			/>
		</PublicShell>
	);
}
