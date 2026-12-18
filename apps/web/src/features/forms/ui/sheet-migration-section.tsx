import type { StoreMigrationResult } from "@jwc/submission-store/migration";
import { Callout } from "@jwc/ui-patterns/components/callout";
import { ConfirmDialog } from "@jwc/ui-patterns/components/confirm-dialog";
import { Button } from "@jwc/ui/components/button";
import { ArrowRightLeft, Loader2, RefreshCw } from "lucide-react";
import { useState } from "react";

import type { FormSheetMigrationPreview } from "../server/sheet-migration";
import { SheetMigrationPreviewBody } from "./sheet-migration-preview";
import { useSheetMigration } from "./use-sheet-migration";

function MigrationWarnings({ data }: { data: FormSheetMigrationPreview }) {
	return (
		<div className="space-y-2.5">
			{data.hasUnpublishedDraft && (
				<Callout title="아직 발행하지 않은 초안 변경이 있습니다" tone="info">
					<p className="text-xs">
						마이그레이션은 현재 발행된 버전을 기준으로 동작합니다. 편집기에서
						수정한 내용을 반영하려면 먼저 발행해주세요.
					</p>
				</Callout>
			)}
			{data.formStatus === "open" && (
				<Callout title="현재 접수 중인 폼입니다" tone="warning">
					<p className="text-xs">
						교체 도중 새 제출과 겹치지 않도록 잠시 접수를 닫은 뒤 실행하는 것을
						권장합니다.
					</p>
				</Callout>
			)}
		</div>
	);
}

function MigrationResultCallout({ result }: { result: StoreMigrationResult }) {
	return (
		<Callout title="응답 시트 마이그레이션을 완료했습니다" tone="success">
			<p className="text-xs">
				응답 {result.migratedRowCount}건을 새 열 구조(
				{result.targetHeaders.length}열)로 옮겼습니다.
				{result.backupSheetName && (
					<>
						{" "}
						원본은{" "}
						<code className="bg-muted rounded px-1 py-0.5 font-mono">
							{result.backupSheetName}
						</code>{" "}
						탭에 보관했습니다.
					</>
				)}
			</p>
		</Callout>
	);
}

function MigrationActions({
	applying,
	hasPreview,
	onApplyClick,
	onPreviewClick,
	previewing,
}: {
	applying: boolean;
	hasPreview: boolean;
	onApplyClick: () => void;
	onPreviewClick: () => void;
	previewing: boolean;
}) {
	const busy = previewing || applying;
	return (
		<div className="flex flex-wrap items-center gap-2.5">
			<Button
				disabled={busy}
				onClick={onPreviewClick}
				type="button"
				variant="outline"
			>
				{previewing ? (
					<Loader2 aria-hidden className="h-4 w-4 animate-spin" />
				) : (
					<RefreshCw aria-hidden className="h-4 w-4" />
				)}
				{hasPreview ? "미리보기 새로고침" : "변경 미리보기"}
			</Button>
			{hasPreview && (
				<Button disabled={busy} onClick={onApplyClick} type="button">
					{applying ? (
						<Loader2 aria-hidden className="h-4 w-4 animate-spin" />
					) : (
						<ArrowRightLeft aria-hidden className="h-4 w-4" />
					)}
					백업 후 마이그레이션 실행
				</Button>
			)}
		</div>
	);
}

function MigrationPreviewPanel({
	busy,
	data,
	onToggleExtra,
	preserved,
}: {
	busy: boolean;
	data: FormSheetMigrationPreview;
	onToggleExtra: (header: string, checked: boolean) => void;
	preserved: readonly string[];
}) {
	return (
		<div className="space-y-4">
			<MigrationWarnings data={data} />
			{!data.preview.needsMigration && (
				<Callout
					title="현재 시트가 이미 최신 폼 구조와 일치합니다"
					tone="success"
				>
					<p className="text-xs">
						열 서식이나 표를 새로 정리하고 싶을 때만 다시 실행하세요.
					</p>
				</Callout>
			)}
			<SheetMigrationPreviewBody
				disabled={busy}
				onToggleExtra={onToggleExtra}
				preserved={preserved}
				preview={data.preview}
			/>
		</div>
	);
}

function MigrationHeader() {
	return (
		<div className="space-y-1">
			<h2 className="text-base font-semibold" id="sheet-migration-heading">
				응답 시트 마이그레이션
			</h2>
			<p className="text-muted-foreground text-sm">
				질문 구조나 선택지를 바꾼 뒤, 기존 응답 시트를 백업 탭으로 보관하고
				변경된 열 순서·유형에 맞게 데이터를 안전하게 재구성합니다.
			</p>
		</div>
	);
}

/** 발행된 폼의 Google Sheets 컬럼·데이터를 최신 정의에 맞게 안전하게 마이그레이션한다 */
export function SheetMigrationSection({ formId }: { formId: string }) {
	const [confirmOpen, setConfirmOpen] = useState(false);
	const migration = useSheetMigration(formId);
	const busy = migration.previewing || migration.applying;
	const confirmDescription = migration.data
		? `원본 탭 "${migration.data.sheetName}"을 백업 탭으로 보관하고, 응답 ${migration.data.preview.rowCount}건을 새 열 구조(${migration.data.preview.targetHeaders.length}열)로 교체합니다.`
		: "";

	return (
		<section
			aria-labelledby="sheet-migration-heading"
			className="bg-card border-border max-w-2xl space-y-4 rounded-2xl border p-5"
		>
			<MigrationHeader />
			<MigrationActions
				applying={migration.applying}
				hasPreview={migration.data !== null}
				onApplyClick={() => setConfirmOpen(true)}
				onPreviewClick={migration.handlePreview}
				previewing={migration.previewing}
			/>
			{migration.error && (
				<Callout role="alert" title={migration.error} tone="danger" />
			)}
			{migration.applied && (
				<MigrationResultCallout result={migration.applied} />
			)}
			{migration.data && (
				<MigrationPreviewPanel
					busy={busy}
					data={migration.data}
					onToggleExtra={migration.handleToggleExtra}
					preserved={migration.preserved}
				/>
			)}
			<ConfirmDialog
				confirmLabel="백업 후 마이그레이션"
				description={confirmDescription}
				onCancel={() => setConfirmOpen(false)}
				onConfirm={async () => {
					setConfirmOpen(false);
					await migration.runApply();
				}}
				open={confirmOpen}
				title="응답 시트를 마이그레이션할까요?"
			/>
		</section>
	);
}
