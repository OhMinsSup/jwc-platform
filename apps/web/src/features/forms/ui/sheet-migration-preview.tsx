import type { SheetMigrationPreview } from "@jwc/form-core/sheet/migration";
import type { ExtraColumnInfo } from "@jwc/form-core/sheet/migration-suggest";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { Badge } from "@jwc/ui/components/badge";
import { Checkbox } from "@jwc/ui/components/checkbox";
import { Label } from "@jwc/ui/components/label";

function SummaryMetrics({ preview }: { preview: SheetMigrationPreview }) {
	return (
		<dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
			<div className="bg-muted/40 rounded-xl border p-3">
				<dt className="text-muted-foreground text-xs">대상 응답</dt>
				<dd className="text-base font-semibold tabular-nums">
					{preview.rowCount}건
				</dd>
			</div>
			<div className="bg-muted/40 rounded-xl border p-3">
				<dt className="text-muted-foreground text-xs">자동 변환 셀</dt>
				<dd className="text-base font-semibold tabular-nums">
					{preview.convertedCellCount}개
				</dd>
			</div>
			<div className="bg-muted/40 rounded-xl border p-3">
				<dt className="text-muted-foreground text-xs">최종 열 수</dt>
				<dd className="text-base font-semibold tabular-nums">
					{preview.targetHeaders.length}열
				</dd>
			</div>
			<div className="bg-muted/40 rounded-xl border p-3">
				<dt className="text-muted-foreground text-xs">변환 후 오류</dt>
				<dd className="text-base font-semibold tabular-nums">
					{preview.validationIssueCount}건
				</dd>
			</div>
		</dl>
	);
}

function ChangeGroup({
	badgeVariant,
	items,
	title,
}: {
	badgeVariant: "default" | "secondary";
	items: readonly { header: string; detail: string }[];
	title: string;
}) {
	if (items.length === 0) {
		return null;
	}
	return (
		<div className="space-y-1.5">
			<h3 className="font-medium">{title}</h3>
			<ul className="space-y-1">
				{items.map((item) => (
					<li className="flex flex-wrap items-center gap-2" key={item.header}>
						<Badge variant={badgeVariant}>{item.header}</Badge>
						<span className="text-muted-foreground text-xs">{item.detail}</span>
					</li>
				))}
			</ul>
		</div>
	);
}

function ColumnChangeList({ preview }: { preview: SheetMigrationPreview }) {
	const { added, kept, removed } = preview.columnChanges;
	const addedItems = added.map((item) => ({
		header: item.header,
		detail: item.source,
	}));
	const notedItems = kept.flatMap((item) =>
		item.note === undefined ? [] : [{ header: item.header, detail: item.note }],
	);
	return (
		<div className="space-y-3 text-sm">
			<ChangeGroup
				badgeVariant="default"
				items={addedItems}
				title="추가 · 변환되는 열"
			/>
			<ChangeGroup
				badgeVariant="secondary"
				items={notedItems}
				title="형식 · 값이 정리되는 기존 열"
			/>
			{removed.length > 0 && (
				<div className="space-y-1.5">
					<h3 className="font-medium">새 탭에서 빠지는 열 (백업 탭에 보관)</h3>
					<div className="flex flex-wrap gap-1.5">
						{removed.map((item) => (
							<Badge key={item.header} variant="outline">
								{item.header}
							</Badge>
						))}
					</div>
				</div>
			)}
		</div>
	);
}

function extraColumnHint(extra: ExtraColumnInfo): string {
	if (extra.consumedBy) {
		return `'${extra.consumedBy}'로 변환됨`;
	}
	return extra.origin === "removed_field" ? "삭제된 질문 열" : "운영자 추가 열";
}

function ExtraColumnItem({
	checked,
	disabled,
	extra,
	onToggle,
}: {
	checked: boolean;
	disabled: boolean;
	extra: ExtraColumnInfo;
	onToggle: (header: string, checked: boolean) => void;
}) {
	const id = `extra-col-${extra.header}`;
	return (
		<Label
			className="border-border bg-background flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2 text-sm font-normal"
			htmlFor={id}
		>
			<Checkbox
				checked={checked}
				disabled={disabled}
				id={id}
				onCheckedChange={(next) => onToggle(extra.header, next === true)}
			/>
			<span className="min-w-0 flex-1">
				<span className="block truncate font-medium">{extra.header}</span>
				<span className="text-muted-foreground block text-xs">
					{extraColumnHint(extra)}
				</span>
			</span>
		</Label>
	);
}

function ExtraColumnsControl({
	extraColumns,
	preserved,
	disabled,
	onToggle,
}: {
	disabled: boolean;
	extraColumns: readonly ExtraColumnInfo[];
	onToggle: (header: string, checked: boolean) => void;
	preserved: readonly string[];
}) {
	if (extraColumns.length === 0) {
		return null;
	}
	return (
		<div className="space-y-2">
			<div className="space-y-0.5">
				<h3 className="text-sm font-medium">정의에 없는 기존 열 유지 여부</h3>
				<p className="text-muted-foreground text-xs">
					체크한 열은 새 탭 오른쪽에 값을 그대로 남깁니다. 체크하지 않은 열도
					백업 탭에 원본 그대로 보관됩니다.
				</p>
			</div>
			<div className="grid gap-2 sm:grid-cols-2">
				{extraColumns.map((extra) => (
					<ExtraColumnItem
						checked={preserved.includes(extra.header)}
						disabled={disabled}
						extra={extra}
						key={extra.header}
						onToggle={onToggle}
					/>
				))}
			</div>
		</div>
	);
}

function SampleRowsTable({ preview }: { preview: SheetMigrationPreview }) {
	if (preview.previewRows.length === 0) {
		return null;
	}
	return (
		<div className="space-y-1.5">
			<h3 className="text-sm font-medium">
				변환 결과 미리보기 (앞 {preview.previewRows.length}건)
			</h3>
			<div className="overflow-x-auto rounded-lg border">
				<table className="w-full border-collapse text-left text-xs">
					<thead className="bg-muted/60">
						<tr>
							{preview.targetHeaders.map((header) => (
								<th
									className="border-b px-2.5 py-2 font-medium whitespace-nowrap"
									key={header}
								>
									{header}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{preview.previewRows.map((row, rowIndex) => (
							<tr className="border-b last:border-b-0" key={row[0] ?? rowIndex}>
								{row.map((cell, cellIndex) => (
									<td
										className="max-w-48 truncate px-2.5 py-1.5 whitespace-nowrap"
										key={`${rowIndex}-${preview.targetHeaders[cellIndex] ?? cellIndex}`}
										title={cell}
									>
										{cell || "—"}
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</div>
	);
}

export function SheetMigrationPreviewBody({
	preview,
	preserved,
	disabled,
	onToggleExtra,
}: {
	disabled: boolean;
	onToggleExtra: (header: string, checked: boolean) => void;
	preserved: readonly string[];
	preview: SheetMigrationPreview;
}) {
	return (
		<div className="space-y-4">
			<SummaryMetrics preview={preview} />
			{preview.skippedNonIdRowCount > 0 && (
				<Callout
					title={`응답 ID가 없는 행 ${preview.skippedNonIdRowCount}건은 새 탭에서 제외됩니다`}
					tone="warning"
				>
					<p className="text-xs">원본 백업 탭에는 모든 행이 그대로 남습니다.</p>
				</Callout>
			)}
			{preview.validationIssueCount > 0 && (
				<Callout
					title={`변환 후 해석 경고가 있는 응답 ${preview.validationIssueCount}건`}
					tone="warning"
				>
					<ul className="list-disc space-y-0.5 pl-4 text-xs">
						{preview.validationSamples.map((sample) => (
							<li key={sample.id}>
								{sample.id}:{" "}
								{Object.entries(sample.issues)
									.map(([header, msg]) => `${header}(${msg})`)
									.join(", ")}
							</li>
						))}
					</ul>
				</Callout>
			)}
			<ColumnChangeList preview={preview} />
			<ExtraColumnsControl
				disabled={disabled}
				extraColumns={preview.extraColumns}
				onToggle={onToggleExtra}
				preserved={preserved}
			/>
			<SampleRowsTable preview={preview} />
		</div>
	);
}
