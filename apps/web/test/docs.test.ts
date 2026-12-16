import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

const ROOT = path.resolve(import.meta.dirname, "../../..");
const SCOPE = "@jwc/";
const FRONTMATTER_KEYS = ["title", "about", "scope", "read_when"] as const;
const QUOTE_HEADER_LINES = [
	"> 다루는 것:",
	"> 언제 읽나:",
	"> 함께 볼 문서:",
] as const;

const MERMAID_BLOCK_RE =
	/## 의존 방향[\s\S]*?```mermaid\n(?<block>[\s\S]*?)```/u;
const MERMAID_EDGE_RE = /^\s+(?<from>[\w-]+) --> (?<to>[\w-]+)$/gmu;
const FENCED_CODE_RE = /```[\s\S]*?```/gu;
const MARKDOWN_LINK_RE = /\]\((?<target>[^)#\s]+)(?:#[^)]*)?\)/gu;
const URI_SCHEME_RE = /^[a-z]+:/iu;
const FRONTMATTER_RE = /^---\n(?<head>[\s\S]*?)\n---\n/u;
const SUMMARY_HEADING_RE = /^## 요약$/mu;

const packageJsonSchema = z.object({
	dependencies: z.record(z.string(), z.string()).optional(),
	name: z.string(),
});

function readRepoFile(relativePath: string): string {
	return readFileSync(path.join(ROOT, relativePath), "utf-8");
}

function listMarkdown(dir: string): string[] {
	return readdirSync(path.join(ROOT, dir))
		.filter((name) => name.endsWith(".md"))
		.toSorted()
		.map((name) => `${dir}/${name}`);
}

function listWorkspacePackageDirs(): string[] {
	return readdirSync(path.join(ROOT, "packages"), { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => `packages/${entry.name}`)
		.toSorted();
}

function stripScope(name: string): string {
	return name.startsWith(SCOPE) ? name.slice(SCOPE.length) : name;
}

function extractDrawnEdges(architectureDoc: string): string[] {
	const block = MERMAID_BLOCK_RE.exec(architectureDoc)?.groups?.block;
	if (!block) {
		return [];
	}
	return [...block.matchAll(MERMAID_EDGE_RE)]
		.map((edge) => `${edge.groups?.from ?? ""} -> ${edge.groups?.to ?? ""}`)
		.toSorted();
}

function extractActualEdges(): string[] {
	const packageJsons = [
		...listWorkspacePackageDirs().map((dir) => `${dir}/package.json`),
		"apps/web/package.json",
	];
	return packageJsons
		.flatMap((file) => {
			const pkg = packageJsonSchema.parse(JSON.parse(readRepoFile(file)));
			const target = stripScope(pkg.name);
			return Object.keys(pkg.dependencies ?? {})
				.filter((dep) => dep.startsWith(SCOPE))
				.map((dep) => `${stripScope(dep)} -> ${target}`);
		})
		.toSorted();
}

function findBrokenRelativeLinks(files: readonly string[]): string[] {
	const broken: string[] = [];
	for (const file of files) {
		const stripped = readRepoFile(file).replaceAll(FENCED_CODE_RE, "");
		for (const match of stripped.matchAll(MARKDOWN_LINK_RE)) {
			const target = match.groups?.target;
			if (!target || URI_SCHEME_RE.test(target)) {
				continue;
			}
			const resolved = path.resolve(ROOT, path.dirname(file), target);
			if (!existsSync(resolved)) {
				broken.push(`${file} -> ${target}`);
			}
		}
	}
	return broken;
}

function findMissingFrontmatter(files: readonly string[]): string[] {
	const missing: string[] = [];
	for (const file of files) {
		const head = FRONTMATTER_RE.exec(readRepoFile(file))?.groups?.head ?? "";
		for (const key of FRONTMATTER_KEYS) {
			if (!new RegExp(`^${key}:`, "mu").test(head)) {
				missing.push(`${file}: missing frontmatter '${key}'`);
			}
		}
	}
	return missing;
}

function findMissingHeaderAndSummary(files: readonly string[]): string[] {
	const missing: string[] = [];
	for (const file of files) {
		const text = readRepoFile(file);
		for (const line of QUOTE_HEADER_LINES) {
			if (!text.includes(line)) {
				missing.push(`${file}: missing '${line}'`);
			}
		}
		if (!SUMMARY_HEADING_RE.test(text)) {
			missing.push(`${file}: missing '## 요약'`);
		}
	}
	return missing;
}

describe("문서 계약", () => {
	const ruleDocs = listMarkdown("docs/rules");
	const guideDocs = listMarkdown("docs/guides");
	const packageDirs = listWorkspacePackageDirs();
	const packageReadmes = packageDirs.map((dir) => `${dir}/README.md`);
	const framedDocs = [
		"docs/README.md",
		"docs/architecture.md",
		...ruleDocs,
		...guideDocs,
	];
	const activeDocs = [
		"AGENTS.md",
		"README.md",
		"apps/web/AGENTS.md",
		"config/env/README.md",
		...framedDocs,
		...packageReadmes,
	];

	it("구조 한눈에의 패키지 의존 그림은 package.json dependencies와 같다", () => {
		const drawn = extractDrawnEdges(readRepoFile("docs/architecture.md"));
		const actual = extractActualEdges();
		expect(drawn).toStrictEqual(actual);
	});

	it("활성 문서의 상대 링크는 모두 존재하는 파일·폴더를 가리킨다", () => {
		expect(findBrokenRelativeLinks(activeDocs)).toStrictEqual([]);
	});

	it("규칙·안내서·지도·구조 문서는 frontmatter를 갖추고 문서 지도에 등록된다", () => {
		const map = readRepoFile("docs/README.md");
		const unlisted = [...ruleDocs, ...guideDocs].filter(
			(file) => !map.includes(path.relative("docs", file)),
		);
		expect(ruleDocs.length).toBeGreaterThan(5);
		expect(findMissingFrontmatter(framedDocs)).toStrictEqual([]);
		expect(unlisted).toStrictEqual([]);
	});

	it("문서 틀 대상과 루트 입구 문서는 머리 인용 세 줄과 요약으로 시작한다", () => {
		const checked = [...framedDocs, "AGENTS.md", "README.md"];
		expect(findMissingHeaderAndSummary(checked)).toStrictEqual([]);
	});

	it("모든 패키지는 README.md를 두고 중복 AGENTS.md를 남기지 않는다", () => {
		const missingReadmes = packageReadmes.filter(
			(file) => !existsSync(path.join(ROOT, file)),
		);
		const leftoverAgents = packageDirs
			.map((dir) => `${dir}/AGENTS.md`)
			.filter((file) => existsSync(path.join(ROOT, file)));
		expect(missingReadmes).toStrictEqual([]);
		expect(leftoverAgents).toStrictEqual([]);
	});
});
