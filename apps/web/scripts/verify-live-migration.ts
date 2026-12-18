import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

import { createTokenProvider } from "@jwc/google/service-account";
import { createSheetsClient, quoteSheetName } from "@jwc/google/sheets-client";
import { sameSheetTitle } from "@jwc/google/spreadsheet-ref";
import { z } from "zod";

import {
	anonymizeSnapshot,
	LiveFormSnapshotSchema,
} from "./migration-snapshot";
import type { LiveFormSnapshot } from "./migration-snapshot";
import {
	formatVerificationReport,
	verifyMigrationSnapshot,
} from "./migration-verifier";

/**
 * 운영/로컬 D1 + Google Sheets를 "읽기 전용"으로 읽어 메모리(FakeSheets)에서만
 * 초안 업그레이드와 시트 마이그레이션을 시뮬레이션하는 로컬 검증 CLI.
 *
 * 사용 예 (apps/web 기준):
 *   pnpm with-env tsx scripts/verify-live-migration.ts -- --slug retreat-2026
 *   pnpm exec dotenv --no-expand -o -e ../../config/env/production/.env -- tsx scripts/verify-live-migration.ts --remote --slug <폼주소>
 *   pnpm exec dotenv --no-expand -o -e ../../config/env/production/.env -- tsx scripts/verify-live-migration.ts --remote --slug <폼주소> --export /tmp/retreat-anon.json
 *   pnpm verify:migration -- --snapshot /tmp/retreat-anon.json
 */

const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,60}$/u;

interface CliOptions {
	exportPath?: string;
	json: boolean;
	remote: boolean;
	slug?: string;
	snapshotPath?: string;
}

const SheetEnvSchema = z.object({
	GOOGLE_PRIVATE_KEY: z.string().min(1),
	GOOGLE_SERVICE_ACCOUNT_EMAIL: z.string().min(1),
	GOOGLE_SPREADSHEET_ID: z.string().min(1),
});

const FormQueryRowSchema = z.object({
	slug: z.string(),
	status: z.enum(["draft", "open", "closed"]),
	sheet_name: z.string(),
	spreadsheet_id: z.string().nullable(),
	draft_definition: z.string(),
	published_definition: z.string().nullable(),
});

const FormListRowSchema = z.object({
	slug: z.string(),
	status: z.string(),
	sheet_name: z.string(),
});

function parseArgs(argv: readonly string[]): CliOptions {
	const opts: CliOptions = { json: false, remote: false };
	for (let i = 0; i < argv.length; i += 1) {
		const arg = argv[i];
		if (arg === "--remote") {
			opts.remote = true;
		} else if (arg === "--json") {
			opts.json = true;
		} else if (arg === "--slug" && argv[i + 1]) {
			opts.slug = argv[i + 1];
			i += 1;
		} else if (arg === "--snapshot" && argv[i + 1]) {
			opts.snapshotPath = argv[i + 1];
			i += 1;
		} else if (arg === "--export" && argv[i + 1]) {
			opts.exportPath = argv[i + 1];
			i += 1;
		}
	}
	return opts;
}

const D1EnvelopeSchema = z.object({ results: z.array(z.unknown()) });
const D1OutputSchema = z.union([
	z.array(D1EnvelopeSchema),
	D1EnvelopeSchema,
	z.array(z.unknown()),
]);

function extractRows(raw: unknown): unknown[] {
	const parsed = D1OutputSchema.safeParse(raw);
	if (!parsed.success) {
		return [];
	}
	const { data } = parsed;
	if (!Array.isArray(data)) {
		return data.results;
	}
	const [first] = data;
	const envelope = D1EnvelopeSchema.safeParse(first);
	return envelope.success ? envelope.data.results : data;
}

function queryD1Rows(sql: string, remote: boolean): unknown[] {
	const args = ["exec", "void", "db", "execute", "--json"];
	if (remote) {
		args.push("--remote", "--yes");
	}
	args.push(sql);
	const stdout = execFileSync("pnpm", args, { encoding: "utf-8" });
	const parsed: unknown = JSON.parse(stdout);
	return extractRows(parsed);
}

async function fetchReadOnlySheet(
	spreadsheetId: string,
	sheetName: string,
	env: z.infer<typeof SheetEnvSchema>,
): Promise<LiveFormSnapshot["sheet"]> {
	const token = createTokenProvider({
		email: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
		privateKeyPem: env.GOOGLE_PRIVATE_KEY,
	});
	// 읽기 전용 메서드(listSheets, getValues)만 노출해 운영 시트 쓰기를 원천 차단한다
	const fullClient = createSheetsClient(spreadsheetId, token);
	const reader = {
		listSheets: () => fullClient.listSheets(),
		getValues: (range: string) => fullClient.getValues(range),
	};
	const tabs = await reader.listSheets();
	const info = tabs.find((sheet) => sameSheetTitle(sheet.title, sheetName));
	const tableNames = tabs.flatMap((s) => s.tables.map((t) => t.name));
	if (!info) {
		return { headers: [], rows: [], tableNames };
	}
	const values = await reader.getValues(`${quoteSheetName(info.title)}!A:ZZ`);
	const [headerRow = [], ...rows] = values;
	return {
		headers: headerRow.map((cell) => String(cell).trim()),
		rows,
		info,
		tableNames,
	};
}

async function loadLiveSnapshot(
	slug: string,
	remote: boolean,
): Promise<LiveFormSnapshot> {
	if (!SLUG_PATTERN.test(slug)) {
		throw new Error(`유효하지 않은 폼 주소(slug): ${slug}`);
	}
	const sql = [
		"SELECT f.slug, f.status, f.sheet_name, f.spreadsheet_id,",
		"f.draft_definition, v.definition AS published_definition",
		"FROM forms f",
		"LEFT JOIN form_versions v ON v.id = f.published_version_id",
		`WHERE f.slug = '${slug}' LIMIT 1`,
	].join(" ");
	const [rawRow] = queryD1Rows(sql, remote);
	if (rawRow === undefined) {
		throw new Error(`폼을 찾을 수 없습니다: ${slug}`);
	}
	const row = FormQueryRowSchema.parse(rawRow);
	const env = SheetEnvSchema.parse(process.env);
	const sheet = await fetchReadOnlySheet(
		row.spreadsheet_id ?? env.GOOGLE_SPREADSHEET_ID,
		row.sheet_name,
		env,
	);
	return {
		slug: row.slug,
		sheetName: row.sheet_name,
		spreadsheetId: null,
		status: row.status,
		draftDefinition: JSON.parse(row.draft_definition),
		publishedDefinition: row.published_definition
			? JSON.parse(row.published_definition)
			: null,
		sheet,
	};
}

function listAvailableForms(remote: boolean): void {
	const rows = z
		.array(FormListRowSchema)
		.parse(
			queryD1Rows(
				"SELECT slug, status, sheet_name FROM forms ORDER BY updated_at DESC LIMIT 30",
				remote,
			),
		);
	process.stdout.write("검증할 폼을 --slug <주소>로 지정해주세요:\n");
	for (const row of rows) {
		process.stdout.write(
			`  - ${row.slug} (상태: ${row.status}, 시트 탭: ${row.sheet_name})\n`,
		);
	}
}

async function main(): Promise<void> {
	const opts = parseArgs(process.argv.slice(2));
	let snapshot: LiveFormSnapshot;
	if (opts.snapshotPath) {
		const raw: unknown = JSON.parse(readFileSync(opts.snapshotPath, "utf-8"));
		snapshot = LiveFormSnapshotSchema.parse(raw);
	} else if (opts.slug) {
		snapshot = await loadLiveSnapshot(opts.slug, opts.remote);
	} else {
		listAvailableForms(opts.remote);
		return;
	}
	if (opts.exportPath) {
		const safe = anonymizeSnapshot(snapshot);
		writeFileSync(opts.exportPath, `${JSON.stringify(safe, null, 2)}\n`, {
			mode: 0o600,
		});
		process.stderr.write(
			`익명화 스냅샷을 저장했습니다 (계좌·개인정보 제거됨): ${opts.exportPath}\n`,
		);
	}
	const report = await verifyMigrationSnapshot(snapshot);
	const output = opts.json
		? `${JSON.stringify(report, null, 2)}\n`
		: `${formatVerificationReport(report)}\n`;
	process.stdout.write(output);
}

try {
	await main();
} catch (error) {
	const message = error instanceof Error ? error.message : String(error);
	process.stderr.write(`마이그레이션 검증 실패: ${message}\n`);
	process.exitCode = 1;
}
