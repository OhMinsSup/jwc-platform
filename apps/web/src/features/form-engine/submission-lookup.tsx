import { lazy, Suspense } from "react";

import { useLoadSubmissionToDraft } from "./edit-submission-button";

const SubmissionLookupDialog = lazy(() =>
	import("../submissions/ui/lookup-form").then((mod) => ({
		default: mod.SubmissionLookupDialog,
	})),
);

interface SubmissionLookupProps {
	onOpenChange: (open: boolean) => void;
	open: boolean;
	turnstileSiteKey: string | null;
}

/** 신청 내역 불러오기. 코드는 처음 열 때 받고, 찾은 신청의 "수정하기"는 신청서 초안으로 연다 */
export function SubmissionLookup({
	onOpenChange,
	open,
	turnstileSiteKey,
}: SubmissionLookupProps) {
	const loadToDraft = useLoadSubmissionToDraft();
	return open ? (
		<Suspense fallback={null}>
			<SubmissionLookupDialog
				onEditSubmission={loadToDraft}
				onOpenChange={onOpenChange}
				open
				turnstileSiteKey={turnstileSiteKey}
			/>
		</Suspense>
	) : null;
}
