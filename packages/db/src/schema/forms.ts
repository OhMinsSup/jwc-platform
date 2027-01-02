import { sql } from "drizzle-orm";
import {
	integer,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

/** 폼 초안과 발행된 정의 스냅샷. */
export const forms = sqliteTable(
	"forms",
	{
		id: text("id").primaryKey(),
		slug: text("slug").notNull().unique(),
		/** draft | open | closed */
		status: text("status", { enum: ["draft", "open", "closed"] })
			.notNull()
			.default("draft"),
		/** 편집 중인 정의 JSON (검증 전일 수 있음) */
		draftDefinition: text("draft_definition", { mode: "json" }).notNull(),
		/** 초안을 저장할 때마다 1씩 는다. 연 뒤로 바뀐 초안을 덮어쓰지 않게 비교한다 */
		draftRevision: integer("draft_revision").notNull().default(0),
		publishedVersionId: text("published_version_id"),
		/** 공개 신청서 목록·사이트맵에 보일지. false면 공유한 링크(/f/slug)로만 들어온다 */
		listed: integer("listed", { mode: "boolean" }).notNull().default(true),
		/** 응답을 저장할 스프레드시트 ID. null이면 기본 스프레드시트(GOOGLE_SPREADSHEET_ID) */
		spreadsheetId: text("spreadsheet_id"),
		/** 응답이 저장되는 시트 탭 이름 */
		sheetName: text("sheet_name").notNull(),
		/** 유니크 비교용(SQLite가 계산): null(기본 스프레드시트)끼리도 같게 보도록 ''로 채운다.
		 *  기본 ID를 직접 적은 설정은 저장할 때 null로 정리한다 (domain/sheet-location.ts) */
		spreadsheetKey: text("spreadsheet_key").generatedAlwaysAs(
			sql`coalesce(spreadsheet_id, '')`,
			{ mode: "virtual" },
		),
		/** 유니크 비교용(SQLite가 계산): Google 탭 이름은 대소문자를 구분하지 않는다 */
		sheetNameKey: text("sheet_name_key").generatedAlwaysAs(
			sql`lower(sheet_name)`,
			{ mode: "virtual" },
		),
		createdAt: integer("created_at").notNull(),
		updatedAt: integer("updated_at").notNull(),
	},
	(table) => [
		// 같은 스프레드시트의 같은 탭을 두 폼이 쓰지 않게 한다 (검사와 저장 사이의 경쟁도 여기서 막힌다).
		// 비교 키는 아래 두 생성 열이다 (drizzle가 식 인덱스를 잘못 따옴표 처리해 생성 열로 둔다)
		uniqueIndex("forms_sheet_location_key_uq").on(
			table.spreadsheetKey,
			table.sheetNameKey,
		),
	],
);

export const formVersions = sqliteTable(
	"form_versions",
	{
		id: text("id").primaryKey(),
		formId: text("form_id")
			.notNull()
			.references(() => forms.id, { onDelete: "cascade" }),
		version: integer("version").notNull(),
		/** 검증을 통과한 FormDefinition JSON. 발행 후 절대 수정하지 않는다. */
		definition: text("definition", { mode: "json" }).notNull(),
		publishedAt: integer("published_at").notNull(),
		publishedBy: text("published_by").notNull(),
	},
	(table) => [
		uniqueIndex("form_versions_form_version_uq").on(
			table.formId,
			table.version,
		),
	],
);

/** 발행 폼 조회 시 무거운 draftDefinition JSON을 읽지 않기 위한 슬림 컬럼 프로젝션 */
export const PUBLISHED_FORM_COLUMNS = {
	id: forms.id,
	slug: forms.slug,
	status: forms.status,
	publishedVersionId: forms.publishedVersionId,
	listed: forms.listed,
	spreadsheetId: forms.spreadsheetId,
	sheetName: forms.sheetName,
	createdAt: forms.createdAt,
	updatedAt: forms.updatedAt,
};
