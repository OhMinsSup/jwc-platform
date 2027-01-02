import { and, count, desc, eq, ne, sql } from "drizzle-orm";

import type { Database } from "./client";
import { isUniqueViolation } from "./errors";
import { forms, formVersions, PUBLISHED_FORM_COLUMNS } from "./schema/forms";
import { submissionKeys } from "./schema/submissions";

export type FormRow = typeof forms.$inferSelect;
export type PublishedFormMetaRow = Pick<
	FormRow,
	| "createdAt"
	| "id"
	| "listed"
	| "publishedVersionId"
	| "sheetName"
	| "slug"
	| "spreadsheetId"
	| "status"
	| "updatedAt"
>;
type FormInsertRow = typeof forms.$inferInsert;
type FormVersionRow = typeof formVersions.$inferSelect;
type FormVersionInsertRow = typeof formVersions.$inferInsert;

export interface PublishedFormRow {
	form: PublishedFormMetaRow;
	version: FormVersionRow;
}

export interface FormEditorRow {
	form: FormRow;
	publishedVersion: FormVersionRow | null;
}

/** 저장 결과. "taken" = 같은 주소(slug)나 탭을 다른 폼이 방금 썼음 (유니크 인덱스) */
type FormInsert = "inserted" | "taken";
type PublishVersionOutcome = "published" | "conflict";
/** 저장 결과. "taken" = 같은 (스프레드시트, 탭)을 다른 폼이 이미 씀 (유니크 인덱스) */
type SheetLocationUpdate = "updated" | "taken";

const draftTitleSql = sql<unknown>`json_extract(${forms.draftDefinition}, '$.title')`;

function listForms(db: Database) {
	return db
		.select({
			id: forms.id,
			slug: forms.slug,
			status: forms.status,
			listed: forms.listed,
			sheetName: forms.sheetName,
			publishedVersionId: forms.publishedVersionId,
			updatedAt: forms.updatedAt,
			draftTitle: draftTitleSql,
			/** 저장소에 저장된 응답 수 (count(col)은 null을 세지 않는다) */
			submissionCount: count(submissionKeys.storedAt),
		})
		.from(forms)
		.leftJoin(submissionKeys, eq(submissionKeys.formId, forms.id))
		.groupBy(forms.id)
		.orderBy(desc(forms.updatedAt));
}

function findFormSummaryById(db: Database, id: string) {
	return db
		.select({
			id: forms.id,
			slug: forms.slug,
			status: forms.status,
			listed: forms.listed,
			publishedVersionId: forms.publishedVersionId,
			spreadsheetId: forms.spreadsheetId,
			sheetName: forms.sheetName,
			draftRevision: forms.draftRevision,
			draftTitle: draftTitleSql,
		})
		.from(forms)
		.where(eq(forms.id, id))
		.get();
}

function selectPublished(db: Database) {
	return db
		.select({ form: PUBLISHED_FORM_COLUMNS, version: formVersions })
		.from(forms)
		.innerJoin(formVersions, eq(forms.publishedVersionId, formVersions.id));
}

/** 공개 목록용: 접수 중이고 목록에 보이도록 둔 폼만 (링크 전용 폼은 빠진다) */
function listOpenPublishedForms(db: Database): Promise<PublishedFormRow[]> {
	return selectPublished(db)
		.where(and(eq(forms.status, "open"), eq(forms.listed, true)))
		.orderBy(desc(forms.updatedAt));
}

/** 발행된 적 있는 모든 폼 (접수 상태·목록 표시와 무관). 신청 내역 찾기가 쓴다 */
function listPublishedForms(db: Database): Promise<PublishedFormRow[]> {
	return selectPublished(db).orderBy(desc(forms.updatedAt));
}

function findPublishedFormById(
	db: Database,
	id: string,
): Promise<PublishedFormRow | undefined> {
	return selectPublished(db).where(eq(forms.id, id)).get();
}

function findPublishedFormBySlug(
	db: Database,
	slug: string,
): Promise<PublishedFormRow | undefined> {
	return selectPublished(db).where(eq(forms.slug, slug)).get();
}

function findFormEditorById(
	db: Database,
	id: string,
): Promise<FormEditorRow | undefined> {
	return db
		.select({ form: forms, publishedVersion: formVersions })
		.from(forms)
		.leftJoin(formVersions, eq(forms.publishedVersionId, formVersions.id))
		.where(eq(forms.id, id))
		.get();
}

async function latestVersionNumber(
	db: Database,
	formId: string,
): Promise<number> {
	const row = await db
		.select({ version: formVersions.version })
		.from(formVersions)
		.where(eq(formVersions.formId, formId))
		.orderBy(desc(formVersions.version))
		.limit(1)
		.get();
	return row?.version ?? 0;
}

async function insertForm(
	db: Database,
	row: FormInsertRow,
): Promise<FormInsert> {
	try {
		await db.insert(forms).values(row);
		return "inserted";
	} catch (error) {
		if (isUniqueViolation(error)) {
			return "taken";
		}
		throw error;
	}
}

/** 초안이 아직 revision일 때만 바꾸고 새 번호를 돌려준다. 그 사이 바뀌었거나 폼이 없으면 undefined */
async function updateDraft(
	db: Database,
	id: string,
	draft: { definition: unknown; revision: number },
	now: number,
): Promise<number | undefined> {
	const [updated] = await db
		.update(forms)
		.set({
			draftDefinition: draft.definition,
			draftRevision: draft.revision + 1,
			updatedAt: now,
		})
		.where(and(eq(forms.id, id), eq(forms.draftRevision, draft.revision)))
		.returning({ revision: forms.draftRevision });
	return updated?.revision;
}

async function publishVersion(
	db: Database,
	version: FormVersionInsertRow,
	now: number,
): Promise<PublishVersionOutcome> {
	try {
		await db.batch([
			db.insert(formVersions).values(version),
			db
				.update(forms)
				.set({ publishedVersionId: version.id, status: "open", updatedAt: now })
				.where(eq(forms.id, version.formId)),
		]);
		return "published";
	} catch (error) {
		if (isUniqueViolation(error)) {
			return "conflict";
		}
		throw error;
	}
}

function listFormsBySheetName(db: Database, sheetName: string) {
	return db
		.select({
			id: forms.id,
			spreadsheetId: forms.spreadsheetId,
			sheetName: forms.sheetName,
		})
		.from(forms)
		.where(eq(forms.sheetNameKey, sql`lower(${sheetName.trim()})`));
}

async function updateSheetLocation(
	db: Database,
	id: string,
	location: Pick<FormRow, "spreadsheetId" | "sheetName">,
	now: number,
): Promise<SheetLocationUpdate> {
	try {
		await db
			.update(forms)
			.set({
				spreadsheetId: location.spreadsheetId,
				sheetName: location.sheetName,
				updatedAt: now,
			})
			.where(eq(forms.id, id));
		return "updated";
	} catch (error) {
		if (isUniqueViolation(error)) {
			return "taken";
		}
		throw error;
	}
}

export interface DeletedFormRow {
	id: string;
	publishedVersionId: string | null;
	slug: string;
	status: FormRow["status"];
}

async function deleteForm(
	db: Database,
	id: string,
): Promise<DeletedFormRow | undefined> {
	const [deleted] = await db.delete(forms).where(eq(forms.id, id)).returning({
		id: forms.id,
		publishedVersionId: forms.publishedVersionId,
		slug: forms.slug,
		status: forms.status,
	});
	return deleted;
}

/** 다시 발행하지 않고 바로 바꾸는 운영 상태 (접수 상태·목록 표시) */
async function updateFormState(
	db: Database,
	id: string,
	patch: Partial<Pick<FormRow, "status" | "listed">>,
	now: number,
): Promise<void> {
	await db
		.update(forms)
		.set({ ...patch, updatedAt: now })
		.where(eq(forms.id, id));
}

function findPreviousVersion(
	db: Database,
	formId: string,
	currentVersionId: string,
): Promise<FormVersionRow | undefined> {
	return db
		.select()
		.from(formVersions)
		.where(
			and(
				eq(formVersions.formId, formId),
				ne(formVersions.id, currentVersionId),
			),
		)
		.orderBy(desc(formVersions.version))
		.limit(1)
		.get();
}

export function createFormsRepository(db: Database) {
	return {
		listForms: () => listForms(db),
		findFormSummaryById: (id: string) => findFormSummaryById(db, id),
		listOpenPublishedForms: () => listOpenPublishedForms(db),
		listPublishedForms: () => listPublishedForms(db),
		findPublishedFormById: (id: string) => findPublishedFormById(db, id),
		findPublishedFormBySlug: (slug: string) =>
			findPublishedFormBySlug(db, slug),
		findFormById: (id: string): Promise<FormRow | undefined> =>
			db.select().from(forms).where(eq(forms.id, id)).get(),
		findFormEditorById: (id: string) => findFormEditorById(db, id),
		findFormBySlug: (slug: string): Promise<FormRow | undefined> =>
			db.select().from(forms).where(eq(forms.slug, slug)).get(),
		findVersion: (id: string): Promise<FormVersionRow | undefined> =>
			db.select().from(formVersions).where(eq(formVersions.id, id)).get(),
		findPreviousVersion: (formId: string, currentVersionId: string) =>
			findPreviousVersion(db, formId, currentVersionId),
		latestVersionNumber: (formId: string) => latestVersionNumber(db, formId),
		insertForm: (row: FormInsertRow) => insertForm(db, row),
		updateDraft: (
			id: string,
			draft: { definition: unknown; revision: number },
			now: number,
		) => updateDraft(db, id, draft, now),
		updateStatus: (id: string, status: FormRow["status"], now: number) =>
			updateFormState(db, id, { status }, now),
		updateListed: (id: string, listed: boolean, now: number) =>
			updateFormState(db, id, { listed }, now),
		publishVersion: (version: FormVersionInsertRow, now: number) =>
			publishVersion(db, version, now),
		listFormsBySheetName: (sheetName: string) =>
			listFormsBySheetName(db, sheetName),
		updateSheetLocation: (
			id: string,
			location: Pick<FormRow, "spreadsheetId" | "sheetName">,
			now: number,
		) => updateSheetLocation(db, id, location, now),
		deleteForm: (id: string) => deleteForm(db, id),
	};
}
