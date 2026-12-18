import { Callout } from "@jwc/ui-patterns/components/callout";
import { ConfirmDialog } from "@jwc/ui-patterns/components/confirm-dialog";
import { Button } from "@jwc/ui/components/button";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";

import { upgradeRetreatDraftFn } from "../functions/sheet-migration";
import { formQueryKeys } from "../queries";
import type { DraftUpgradeStatus } from "../server/draft-upgrade";

function useDraftUpgradeAction(formId: string) {
	const queryClient = useQueryClient();
	const [error, setError] = useState<string | null>(null);
	const [upgradedSummary, setUpgradedSummary] = useState<string[] | null>(null);
	const mutation = useMutation({
		mutationFn: () => upgradeRetreatDraftFn({ data: { formId } }),
	});

	const apply = async () => {
		setError(null);
		try {
			const result = await mutation.mutateAsync();
			if (!result.ok) {
				setError(result.message);
				return;
			}
			setUpgradedSummary(result.data.summary);
			await queryClient.invalidateQueries({
				queryKey: formQueryKeys.detail(formId),
			});
		} catch {
			setError(
				"초안 구조를 업데이트하지 못했습니다. 잠시 후 다시 시도해주세요.",
			);
		}
	};

	return { apply, error, pending: mutation.isPending, upgradedSummary };
}

function UpgradeCompletedCallout({
	formId,
	summary,
}: {
	formId: string;
	summary: readonly string[];
}) {
	return (
		<Callout title="초안을 최신 구조로 업데이트했습니다" tone="success">
			<ul className="list-disc space-y-0.5 pl-4 text-xs">
				{summary.map((item) => (
					<li key={item}>{item}</li>
				))}
			</ul>
			<p className="mt-2 text-xs">
				편집기에서 내용을 검토하고 발행한 뒤, 아래 응답 시트 마이그레이션을
				실행하세요.
			</p>
			<div className="mt-2.5">
				<Link
					className="text-foreground inline-flex items-center gap-1 text-xs font-medium underline"
					params={{ formId }}
					to="/admin/forms/$formId"
				>
					편집기에서 확인하고 발행하기
					<ArrowRight aria-hidden className="h-3.5 w-3.5" />
				</Link>
			</div>
		</Callout>
	);
}

function UpgradePreviewList({ status }: { status: DraftUpgradeStatus }) {
	return (
		<div className="space-y-3">
			<ul className="text-muted-foreground list-disc space-y-1 pl-4 text-sm">
				{status.summary.map((item) => (
					<li key={item}>{item}</li>
				))}
			</ul>
			<Callout title="운영 설정은 그대로 유지됩니다" tone="info">
				<p className="text-xs">
					제목·설명·마감일·입금 계좌·회비·문자 알림·표시 설정과 커스텀 질문은
					건드리지 않으며, 바로 발행하지 않고 초안으로만 저장합니다.
				</p>
			</Callout>
			{status.issues.length > 0 && (
				<Callout
					title="자동 변환 중 확인이 필요한 항목이 있습니다"
					tone="warning"
				>
					<ul className="list-disc space-y-0.5 pl-4 text-xs">
						{status.issues.map((issue) => (
							<li key={`${issue.path}-${issue.message}`}>{issue.message}</li>
						))}
					</ul>
				</Callout>
			)}
		</div>
	);
}

function DraftUpgradeHeader() {
	return (
		<div className="space-y-1">
			<h2 className="text-base font-semibold" id="draft-upgrade-heading">
				신청서 초안 구조 업데이트
			</h2>
			<p className="text-muted-foreground text-sm">
				이전 수련회 양식 항목이 남아 있습니다. 한 번에 최신 질문 구조로
				초안(draftDefinition)을 정리할 수 있습니다.
			</p>
		</div>
	);
}

function DraftUpgradePendingBody({
	onOpenConfirm,
	pending,
	status,
}: {
	onOpenConfirm: () => void;
	pending: boolean;
	status: DraftUpgradeStatus;
}) {
	return (
		<>
			<UpgradePreviewList status={status} />
			<div>
				<Button
					disabled={pending || status.issues.length > 0}
					onClick={onOpenConfirm}
					type="button"
				>
					{pending ? (
						<Loader2 aria-hidden className="h-4 w-4 animate-spin" />
					) : (
						<Sparkles aria-hidden className="h-4 w-4" />
					)}
					초안 구조 업데이트
				</Button>
			</div>
		</>
	);
}

/** 2027 수련회 질문 구조 기준 draftDefinition 변환 섹션 */
export function DraftUpgradeSection({
	formId,
	status,
}: {
	formId: string;
	status: DraftUpgradeStatus;
}) {
	const [confirmOpen, setConfirmOpen] = useState(false);
	const { apply, error, pending, upgradedSummary } =
		useDraftUpgradeAction(formId);

	if (!status.applicable && upgradedSummary === null) {
		return null;
	}

	return (
		<section
			aria-labelledby="draft-upgrade-heading"
			className="bg-card border-border max-w-2xl space-y-4 rounded-2xl border p-5"
		>
			<DraftUpgradeHeader />
			{upgradedSummary ? (
				<UpgradeCompletedCallout formId={formId} summary={upgradedSummary} />
			) : (
				<DraftUpgradePendingBody
					onOpenConfirm={() => setConfirmOpen(true)}
					pending={pending}
					status={status}
				/>
			)}
			{error && <Callout role="alert" title={error} tone="danger" />}
			<ConfirmDialog
				confirmLabel="초안 업데이트"
				description="현재 저장된 초안의 질문 구조를 최신 수련회 양식으로 바꿉니다. 발행은 자동으로 진행되지 않으므로 편집기에서 확인 후 발행할 수 있습니다."
				onCancel={() => setConfirmOpen(false)}
				onConfirm={async () => {
					setConfirmOpen(false);
					await apply();
				}}
				open={confirmOpen}
				title="신청서 초안 구조를 업데이트할까요?"
			/>
		</section>
	);
}
