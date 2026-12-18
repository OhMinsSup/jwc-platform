import type { FormDefinition } from "@jwc/form-core/definition/definition";
import type { SheetMigrationPreview } from "@jwc/form-core/sheet/migration";
import type { SheetMigrationPreset } from "@jwc/form-core/sheet/migration-suggest";

import type { StoreTarget, SubmissionStore } from "./port";

/**
 * 시트 기반 응답 저장소 전용 마이그레이션 Seam.
 * 저장소 독립 포트(SubmissionStore)와 분리해 Google Sheets 어댑터만 이 계약을 구현한다.
 */

export interface StoreMigrationOptions {
	now?: number;
	/** 새 탭에 남길 추가/삭제 열 이름. 생략 시 기본값 적용 */
	preserveExtraHeaders?: readonly string[];
	/** 도메인별 호환 열 매핑 프리셋 */
	preset?: SheetMigrationPreset;
	/** 이전 발행 버전 정의 (삭제된 질문 열과 운영자 추가 열 구분) */
	previousDefinition?: FormDefinition;
}

export interface StoreMigrationResult {
	/** 원본 탭이 옮겨진 백업 탭 이름. 기존 탭이 없어 새로 만들기만 했으면 null */
	backupSheetName: string | null;
	convertedCellCount: number;
	migratedRowCount: number;
	targetHeaders: string[];
	validationIssueCount: number;
}

export interface SheetMigratableStore {
	/** 기존 시트를 백업하고 대상 정의에 맞는 컬럼·데이터로 원자 교체한다 */
	migrate: (
		target: StoreTarget,
		options?: StoreMigrationOptions,
	) => Promise<StoreMigrationResult>;
	/** 현재 시트를 대상 정의로 마이그레이션할 때의 변경 미리보기 (쓰기 없음) */
	previewMigration: (
		target: StoreTarget,
		options?: StoreMigrationOptions,
	) => Promise<SheetMigrationPreview>;
}

export interface BoundSheetMigrator {
	migrate: (options?: StoreMigrationOptions) => Promise<StoreMigrationResult>;
	previewMigration: (
		options?: StoreMigrationOptions,
	) => Promise<SheetMigrationPreview>;
}

export function isSheetMigratableStore(
	store: SubmissionStore,
): store is SubmissionStore & SheetMigratableStore {
	return (
		"previewMigration" in store &&
		typeof store.previewMigration === "function" &&
		"migrate" in store &&
		typeof store.migrate === "function"
	);
}

export function bindSheetMigrator(
	store: SheetMigratableStore,
	target: StoreTarget,
): BoundSheetMigrator {
	return {
		previewMigration: (options) => store.previewMigration(target, options),
		migrate: (options) => store.migrate(target, options),
	};
}
