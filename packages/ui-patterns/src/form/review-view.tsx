import type { Answers } from "@jwc/form-core/answers/value";
import type {
	FormDefinition,
	PageDef,
} from "@jwc/form-core/definition/definition";
import { isDisplayOnly } from "@jwc/form-core/definition/fields";
import type { FieldDef } from "@jwc/form-core/definition/fields";
import type { FormLayout } from "@jwc/form-core/definition/layout";
import { formatFieldValue } from "@jwc/form-core/field-types/values";
import { visibleFields } from "@jwc/form-core/logic/visibility";
import type { Visibility } from "@jwc/form-core/logic/visibility";
import { computeAmount, exemptionOf } from "@jwc/form-core/payment";
import { Button } from "@jwc/ui/components/button";
import { Pencil } from "lucide-react";

const WON_FORMAT = new Intl.NumberFormat("ko-KR");

function formatWon(amount: number): string {
	return `${WON_FORMAT.format(amount)}원`;
}

/** 확인 화면이 읽는 값: 정의와, 호출자가 이미 계산한 레이아웃·표시 상태 */
export interface ReviewSource {
	definition: FormDefinition;
	layout: FormLayout;
	visibility: Visibility;
}

interface ReviewViewProps extends ReviewSource {
	onEdit: (pageId: string) => void;
}

interface ReviewSectionProps {
	answers: Answers;
	/** 이 페이지에서 표시되는 질문 */
	fields: readonly FieldDef[];
	onEdit: (pageId: string) => void;
	page: PageDef;
}

/** 페이지 하나의 답변 요약 + 그 페이지로 돌아가는 수정 버튼 */
function ReviewSection({ page, fields, answers, onEdit }: ReviewSectionProps) {
	return (
		<section className="bg-card overflow-hidden rounded-xl border">
			<header className="border-rule flex items-center justify-between gap-2 border-b px-4 py-3 sm:px-5">
				<h3 className="min-w-0 truncate font-semibold">{page.title}</h3>
				<Button
					className="-mr-2 shrink-0"
					onClick={() => onEdit(page.id)}
					size="sm"
					variant="ghost"
				>
					<Pencil className="mr-1 h-3.5 w-3.5" />
					수정
				</Button>
			</header>
			<dl className="divide-rule divide-y">
				{fields
					.filter((field) => !isDisplayOnly(field))
					.map((field) => {
						const value = answers[field.id];
						return (
							<div
								className="flex flex-col gap-0.5 px-4 py-2.5 text-sm sm:flex-row sm:items-baseline sm:justify-between sm:gap-4 sm:px-5"
								key={field.id}
							>
								<dt className="text-muted-foreground shrink-0 sm:max-w-[45%]">
									{field.label}
								</dt>
								<dd className="min-w-0 font-medium [overflow-wrap:anywhere] whitespace-pre-line sm:text-right">
									{value === undefined ? "-" : formatFieldValue(field, value)}
								</dd>
							</div>
						);
					})}
			</dl>
		</section>
	);
}

/** 납부 금액 한 줄. 회비 설정이 없으면 없음, 면제면 "면제 (VIP)" */
function AmountSummary({
	amount,
	exemption,
}: {
	amount: number | null;
	exemption: string | null;
}) {
	if (amount === null) {
		return null;
	}
	return (
		<p className="bg-raised flex flex-wrap items-baseline justify-between gap-2 rounded-xl px-4 py-4 text-sm sm:px-5">
			납부 금액{" "}
			<strong className="text-lg font-bold tabular-nums">
				{exemption === null ? formatWon(amount) : `면제 (${exemption})`}
			</strong>
		</p>
	);
}

/** 제출 전 확인 화면. 표시값은 시트/문자와 같은 formatFieldValue로 만든다 (표현 일관성). */
export function ReviewView({
	definition,
	layout,
	onEdit,
	visibility,
}: ReviewViewProps) {
	const amount = computeAmount(definition, visibility.answers);

	return (
		<div className="space-y-4">
			{layout.pages.map((page, pageIndex) =>
				visibility.pageVisible[pageIndex] === 1 ? (
					<ReviewSection
						answers={visibility.answers}
						fields={visibleFields(layout, visibility, pageIndex)}
						key={page.id}
						onEdit={onEdit}
						page={page}
					/>
				) : null,
			)}
			<AmountSummary
				amount={amount}
				exemption={exemptionOf(definition, visibility.answers)}
			/>
		</div>
	);
}
