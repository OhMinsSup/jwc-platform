import type { FormStatus } from "@jwc/form-core/definition/acceptance";
import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";

import { FORM_STATUS_META } from "../domain/form-status";

/** 폼 상태 배지: 상태 → 라벨/어조는 FORM_STATUS_META 표에서 온다 */
export function FormStatusBadge({
	status,
	className,
}: {
	status: FormStatus;
	className?: string;
}) {
	const meta = FORM_STATUS_META[status];
	return (
		<StatusBadge
			className={className}
			hint={meta.hint}
			label={meta.label}
			tone={meta.tone}
		/>
	);
}
