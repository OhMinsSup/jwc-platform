import { Callout } from "@jwc/ui-patterns/components/callout";
import { CountFilter } from "@jwc/ui-patterns/components/count-filter";
import { EmptyState } from "@jwc/ui-patterns/components/empty-state";
import {
	Disclosure,
	IssueList,
	Section,
} from "@jwc/ui-patterns/components/form-controls";
import { StatusBadge } from "@jwc/ui-patterns/components/status-badge";
import { Badge } from "@jwc/ui/components/badge";
import { Button } from "@jwc/ui/components/button";
import { CalendarX, SlidersHorizontal } from "lucide-react";
import { useState } from "react";

const FILTER_OPTIONS = [
	{ value: "all", label: "전체", count: 24 },
	{ value: "open", label: "접수 중", count: 14 },
	{ value: "closed", label: "마감", count: 7 },
	{ value: "draft", label: "초안", count: 3 },
] as const;

type FilterKey = (typeof FILTER_OPTIONS)[number]["value"];

function BadgeShowcase() {
	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2">
				<StatusBadge hint="아직 발행하지 않음" label="초안" tone="neutral" />
				<StatusBadge hint="신청을 받고 있음" label="접수 중" tone="positive" />
				<StatusBadge hint="입금 대기 중" label="마감" tone="cautionary" />
				<StatusBadge hint="오류 발생" label="발송 실패" tone="negative" />
				<StatusBadge hint="신규 기능" label="진행 예정" tone="brand" />
				<StatusBadge label="점 없음" showDot={false} tone="brand" />
			</div>
			<div className="flex flex-wrap items-center gap-2">
				<Badge variant="default">Default</Badge>
				<Badge variant="secondary">Secondary</Badge>
				<Badge variant="outline">Outline</Badge>
				<Badge variant="destructive">Destructive</Badge>
			</div>
		</div>
	);
}

function CalloutShowcase() {
	return (
		<div className="grid gap-3 sm:grid-cols-2">
			<Callout title="안내 메시지 (Info)" tone="info">
				<p>신청을 제출하면 입력한 연락처로 확인 문자가 발송됩니다.</p>
			</Callout>
			<Callout title="처리 완료 (Success)" tone="success">
				<p>응답 시트와 회비 납입 상태가 정상적으로 동기화되었습니다.</p>
			</Callout>
			<Callout title="주의 필요 (Warning)" tone="warning">
				<p>마감 시각 이후에는 새 응답을 받지 않습니다.</p>
			</Callout>
			<Callout title="오류 안내 (Danger)" tone="danger">
				<p>필수 입력 항목을 모두 채운 뒤 다시 시도해 주세요.</p>
			</Callout>
		</div>
	);
}

function ListPatternsShowcase() {
	const [filter, setFilter] = useState<FilterKey>("all");
	return (
		<div className="space-y-5">
			<CountFilter
				label="상태별 거르기"
				onChange={setFilter}
				options={FILTER_OPTIONS}
				value={filter}
			/>
			<EmptyState
				action={<Button size="sm">새 신청서 만들기</Button>}
				description="조건에 맞는 항목이 없을 때 이유와 다음 행동을 안내합니다."
				icon={CalendarX}
				title="표시할 항목이 없습니다"
			/>
			<Disclosure
				badge="설정됨"
				icon={SlidersHorizontal}
				label="고급 옵션 펼치기"
			>
				<p className="text-muted-foreground type-label1 pt-2">
					접혀 있는 동안 내용은 마운트되지 않으며, 펼쳤을 때만 표시됩니다.
				</p>
			</Disclosure>
		</div>
	);
}

/** 피드백·상태·목록 패턴 카탈로그 */
export function PatternsSection() {
	return (
		<div className="space-y-6">
			<Section
				description="도메인은 Tailwind 클래스 대신 의미 어조(tone)만 전달합니다 (Montage ContentBadge 규격)."
				id="ds-badges"
				title="상태 배지 (StatusBadge · Badge)"
			>
				<BadgeShowcase />
			</Section>
			<Section
				description="8% 반투명 상태 표면 + 12px 반경 + 아이콘으로 색만으로 구분하지 않습니다 (Montage SectionMessage)."
				id="ds-callouts"
				title="안내 상자 (Callout · IssueList)"
			>
				<div className="space-y-4">
					<CalloutShowcase />
					<IssueList
						issues={[
							"첫 번째 질문의 제목이 비어 있습니다.",
							"회비 계좌 안내 문구를 입력해 주세요.",
						]}
					/>
				</div>
			</Section>
			<Section
				description="관리자 목록에서 상태 필터·빈 상태·접기 영역으로 쓰는 조합 패턴입니다."
				id="ds-list-patterns"
				title="목록 · 접기 패턴 (CountFilter · EmptyState · Disclosure)"
			>
				<ListPatternsShowcase />
			</Section>
		</div>
	);
}
