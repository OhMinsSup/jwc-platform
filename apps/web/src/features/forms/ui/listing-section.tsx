import { LabeledSwitch } from "@jwc/ui-patterns/components/pickers";
import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useOptimistic, useState, useTransition } from "react";

import { setFormListedFn } from "../functions/admin";
import { formQueryKeys } from "../queries";

const LISTING_HINT =
	"공개 신청서 목록과 검색에 보이지 않고, 공유한 링크로만 들어올 수 있습니다";

/** 링크 전용 표시. 목록에 보이는 폼은 따로 표시하지 않는다 */
export function ListingBadge({
	listed,
	className,
}: {
	listed: boolean;
	className?: string;
}) {
	if (listed) {
		return null;
	}
	return (
		<StatusBadge
			className={className}
			hint={LISTING_HINT}
			label="링크 전용"
			showDot={false}
		/>
	);
}

/** React 19 useOptimistic + async useTransition으로 즉시 반영하고 실패하면 되돌린다 */
function useListingToggle(form: { id: string; listed: boolean }) {
	const queryClient = useQueryClient();
	const [error, setError] = useState<string | null>(null);
	const [pending, startTransition] = useTransition();
	const [listed, setOptimisticListed] = useOptimistic(form.listed);
	const mutation = useMutation({
		mutationFn: (next: boolean) =>
			setFormListedFn({ data: { formId: form.id, listed: next } }),
	});
	const change = (next: boolean) => {
		startTransition(async () => {
			setOptimisticListed(next);
			try {
				const result = await mutation.mutateAsync(next);
				setError(result.ok ? null : result.message);
				await Promise.all([
					queryClient.invalidateQueries({
						queryKey: formQueryKeys.summary(form.id),
					}),
					queryClient.invalidateQueries({
						queryKey: formQueryKeys.adminList(),
					}),
					queryClient.invalidateQueries({
						queryKey: formQueryKeys.openList(),
					}),
				]);
			} catch {
				setError("목록 표시를 바꾸지 못했습니다. 잠시 후 다시 시도해주세요.");
			}
		});
	};
	return { change, error, listed, pending };
}

/** 공개 신청서 목록 표시 켜기/끄기. 접수 상태처럼 다시 발행하지 않아도 바로 반영된다 */
export function ListingSection({
	form,
}: {
	form: { id: string; listed: boolean };
}) {
	const { change, error, listed, pending } = useListingToggle(form);
	return (
		<section
			aria-busy={pending}
			aria-labelledby="listing-heading"
			className="bg-card border-border max-w-xl space-y-4 rounded-2xl border p-5"
		>
			<div className="flex items-start justify-between gap-4">
				<div className="space-y-1">
					<h2 className="text-base font-semibold" id="listing-heading">
						신청서 목록에 표시
					</h2>
					<p className="text-muted-foreground text-sm">
						끄면 첫 화면의 신청서 목록과 검색 결과에서 빠지고, 신청 링크를 받은
						사람만 들어올 수 있습니다. 다시 발행하지 않아도 바로 반영됩니다.
					</p>
				</div>
				<LabeledSwitch checked={listed} label="목록에 표시" onChange={change} />
			</div>
			{error && (
				<p className="text-destructive text-sm" role="alert">
					{error}
				</p>
			)}
		</section>
	);
}
