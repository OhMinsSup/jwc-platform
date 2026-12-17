import { createFileRoute, getRouteApi } from "@tanstack/react-router";

import { DeviceSubmissionList } from "../features/submissions/ui/device-submission-list";
import { SubmissionLookupForm } from "../features/submissions/ui/lookup-form";
import { PublicMenuDrawer } from "../features/submissions/ui/public-menu-drawer";
import { pageMeta } from "../platform/metadata";
import { PublicShell } from "../platform/ui/public-shell";

export const Route = createFileRoute("/me")({
	head: () => ({
		meta: pageMeta({
			title: "내 신청 내역",
			description:
				"이 기기에서 신청한 내역을 보거나, 이름과 휴대폰 번호로 신청 내역 링크를 문자로 다시 받습니다.",
		}),
	}),
	component: MySubmissionsPage,
});

const rootApi = getRouteApi("__root__");
const DEVICE_HEADING_ID = "device-submissions-heading";
const LOOKUP_HEADING_ID = "submission-lookup-heading";

/**
 * 내 신청 내역: ① 이 기기(브라우저)에 남은 신청 내역은 바로 열고,
 * ② 다른 기기에서 신청했다면 이름 + 번호를 넣어 그 번호로 링크를 문자로 받는다.
 * 답변은 이 화면에 보이지 않는다 (링크를 가진 사람만 신청 내역을 연다).
 */
function MySubmissionsPage() {
	const { turnstileSiteKey, vapidPublicKey } = rootApi.useLoaderData();
	return (
		<PublicShell
			headerEnd={<PublicMenuDrawer vapidPublicKey={vapidPublicKey} />}
		>
			<h1 className="type-title2 font-bold">내 신청 내역</h1>
			<p className="text-muted-foreground type-body2 mt-2">
				신청한 신청서의 접수 내용과 입금 안내를 다시 확인합니다.
			</p>

			<section aria-labelledby={DEVICE_HEADING_ID} className="mt-8">
				<h2
					className="type-body2 mb-3 px-1 font-semibold"
					id={DEVICE_HEADING_ID}
				>
					이 기기에서 신청한 내역
				</h2>
				<DeviceSubmissionList />
			</section>

			<section
				aria-labelledby={LOOKUP_HEADING_ID}
				className="bg-card border-border mt-10 rounded-2xl border p-5 sm:p-6"
			>
				<h2 className="type-headline2 font-semibold" id={LOOKUP_HEADING_ID}>
					다른 기기에서 신청했나요?
				</h2>
				<p className="text-muted-foreground type-label1 mt-1 mb-5">
					신청할 때 적은 이름과 휴대폰 번호를 넣으면, 그 번호로 신청 내역 링크를
					문자로 보내 드립니다.
				</p>
				<SubmissionLookupForm turnstileSiteKey={turnstileSiteKey} />
			</section>
		</PublicShell>
	);
}
