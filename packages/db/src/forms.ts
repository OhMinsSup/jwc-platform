import { count, desc, eq, sql } from "drizzle-orm";

import type { Database } from "./client";
import { isUniqueViolation } from "./errors";
import { forms, formVersions } from "./schema/forms";
import { submissionKeys } from "./schema/submissions";

export type FormRow = typeof forms.$inferSelect;
type FormInsertRow = typeof forms.$inferInsert;
type FormVersionRow = typeof formVersions.$inferSelect;
type FormVersionInsertRow = typeof formVersions.$inferInsert;

export interface PublishedFormRow {
	form: FormRow;
	version: FormVersionRow;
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
			publishedVersionId: forms.publishedVersionId,
			spreadsheetId: forms.spreadsheetId,
			sheetName: forms.sheetName,
			draftTitle: draftTitleSql,
		})
		.from(forms)
		.where(eq(forms.id, id))
		.get();
}

function listOpenPublishedForms(db: Database): Promise<PublishedFormRow[]> {
	return db
		.select({ form: forms, version: formVersions })
		.from(forms)
		.innerJoin(formVersions, eq(forms.publishedVersionId, formVersions.id))
		.where(eq(forms.status, "open"))
		.orderBy(desc(forms.updatedAt));
}

function findPublishedFormById(
	db: Database,
	id: string,
): Promise<PublishedFormRow | undefined> {
	return db
		.select({ form: forms, version: formVersions })
		.from(forms)
		.innerJoin(formVersions, eq(forms.publishedVersionId, formVersions.id))
		.where(eq(forms.id, id))
		.get();
}

function findPublishedFormBySlug(
	db: Database,
	slug: string,
): Promise<PublishedFormRow | undefined> {
	return db
		.select({ form: forms, version: formVersions })
		.from(forms)
		.innerJoin(formVersions, eq(forms.publishedVersionId, formVersions.id))
		.where(eq(forms.slug, slug))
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
		.where(eq(forms.sheetNameKey, sheetName.trim().toLowerCase()));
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

export function createFormsRepository(db: Database) {
	return {
		listForms: () => listForms(db),
		findFormSummaryById: (id: string) => findFormSummaryById(db, id),
		listOpenPublishedForms: () => listOpenPublishedForms(db),
		findPublishedFormById: (id: string) => findPublishedFormById(db, id),
		findPublishedFormBySlug: (slug: string) =>
			findPublishedFormBySlug(db, slug),
		findFormById: (id: string): Promise<FormRow | undefined> =>
			db.select().from(forms).where(eq(forms.id, id)).get(),
		findFormBySlug: (slug: string): Promise<FormRow | undefined> =>
			db.select().from(forms).where(eq(forms.slug, slug)).get(),
		findVersion: (id: string): Promise<FormVersionRow | undefined> =>
			db.select().from(formVersions).where(eq(formVersions.id, id)).get(),
		latestVersionNumber: (formId: string) => latestVersionNumber(db, formId),
		insertForm: (row: FormInsertRow) => insertForm(db, row),
		updateDraft: async (
			id: string,
			draftDefinition: unknown,
			now: number,
		): Promise<void> => {
			await db
				.update(forms)
				.set({ draftDefinition, updatedAt: now })
				.where(eq(forms.id, id));
		},
		updateStatus: async (
			id: string,
			status: FormRow["status"],
			now: number,
		): Promise<void> => {
			await db
				.update(forms)
				.set({ status, updatedAt: now })
				.where(eq(forms.id, id));
		},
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
