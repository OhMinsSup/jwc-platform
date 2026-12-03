import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import type { StatusTone } from "@jwc/ui-patterns/components/status-badge";
import { cn } from "@jwc/ui/lib/utils";
import type { ReactNode } from "react";

import { DateTimeText } from "../../../platform/ui/date-time-text";
import {
	AUDIT_ACTION_LABELS,
	INVITE_STATUS_LABELS,
} from "../domain/admin-access";
import type { InviteStatus } from "../domain/admin-access";

export interface InviteItem {
	createdAt: number;
	email: string;
	expiresAt: number;
	id: string;
	status: InviteStatus;
}

export interface AuditItem {
	action: string;
	actorName: string | null;
	at: number;
	id: string;
	targetId: string;
	targetType: string;
}

/** 초대 상태 → 배지 의미 어조. 색 + 점 + 글자로 구분한다 */
const INVITE_STATUS_TONE: Record<InviteStatus, StatusTone> = {
	pending: "cautionary",
	used: "positive",
	expired: "neutral",
};

const TH =
	"bg-raised border-b border-rule px-4 py-2.5 text-left font-semibold text-faint-foreground type-caption1";
const TD = "px-4 py-3";

function isAuditAction(
	action: string,
): action is keyof typeof AUDIT_ACTION_LABELS {
	return action in AUDIT_ACTION_LABELS;
}

/** 표에 없는 작업(이전 버전 기록 등)은 원래 이름을 그대로 보여 준다 */
function auditLabel(action: string): string {
	return isAuditAction(action) ? AUDIT_ACTION_LABELS[action] : action;
}

function TableFrame({
	caption,
	children,
}: {
	caption: string;
	children: ReactNode;
}) {
	return (
		<div className="bg-card border-border overflow-auto rounded-2xl border">
			<table className="type-label1 w-full whitespace-nowrap">
				<caption className="sr-only">{caption}</caption>
				{children}
			</table>
		</div>
	);
}

function InviteBadge({ status }: { status: InviteStatus }) {
	return (
		<StatusBadge
			label={INVITE_STATUS_LABELS[status]}
			tone={INVITE_STATUS_TONE[status]}
		/>
	);
}

export function InvitesTable({ invites }: { invites: readonly InviteItem[] }) {
	return (
		<TableFrame caption="최근 초대">
			<thead>
				<tr>
					<th className={TH} scope="col">
						이메일
					</th>
					<th className={TH} scope="col">
						발급
					</th>
					<th className={TH} scope="col">
						만료
					</th>
					<th className={TH} scope="col">
						상태
					</th>
				</tr>
			</thead>
			<tbody className="divide-y">
				{invites.map((invite) => (
					<tr className="hover:bg-muted/40" key={invite.id}>
						<td className={cn(TD, "font-medium")}>{invite.email}</td>
						<td className={cn(TD, "text-muted-foreground tabular-nums")}>
							<DateTimeText value={invite.createdAt} />
						</td>
						<td className={cn(TD, "text-muted-foreground tabular-nums")}>
							<DateTimeText value={invite.expiresAt} />
						</td>
						<td className={TD}>
							<InviteBadge status={invite.status} />
						</td>
					</tr>
				))}
			</tbody>
		</TableFrame>
	);
}

export function AuditTable({ entries }: { entries: readonly AuditItem[] }) {
	return (
		<TableFrame caption="최근 활동">
			<thead>
				<tr>
					<th className={TH} scope="col">
						시각
					</th>
					<th className={TH} scope="col">
						작업
					</th>
					<th className={TH} scope="col">
						관리자
					</th>
					<th className={TH} scope="col">
						대상
					</th>
				</tr>
			</thead>
			<tbody className="divide-y">
				{entries.map((entry) => (
					<tr className="hover:bg-muted/40" key={entry.id}>
						<td className={cn(TD, "text-muted-foreground tabular-nums")}>
							<DateTimeText value={entry.at} />
						</td>
						<td className={cn(TD, "font-medium")}>
							{auditLabel(entry.action)}
						</td>
						<td className={TD}>{entry.actorName ?? "(삭제된 계정)"}</td>
						<td className={cn(TD, "text-muted-foreground font-mono text-xs")}>
							{entry.targetType}/{entry.targetId}
						</td>
					</tr>
				))}
			</tbody>
		</TableFrame>
	);
}
