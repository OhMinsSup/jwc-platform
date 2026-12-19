import { readFileSync } from "node:fs";

import { describe, expect, it } from "vite-plus/test";

import { COLOR_TOKEN_GROUPS } from "../src/lib/color-tokens";
import {
	ELEVATION_TOKENS,
	RADIUS_TOKENS,
	TYPOGRAPHY_TOKENS,
} from "../src/lib/tokens";

const globalsCss = readFileSync(
	new URL("../src/styles/globals.css", import.meta.url),
	"utf-8",
);
const typographyCss = readFileSync(
	new URL("../src/styles/typography.css", import.meta.url),
	"utf-8",
);

const DARK_MEDIA_SPLIT = "@media (prefers-color-scheme: dark) {";
const [lightSection = "", darkAndRest = ""] =
	globalsCss.split(DARK_MEDIA_SPLIT);
const [darkSection = ""] = darkAndRest.split("@theme inline");

interface Rgba {
	a: number;
	b: number;
	g: number;
	r: number;
}

function parseHex(hex: string): Rgba {
	const raw = hex.replace(/^#/u, "");
	const r = Number.parseInt(raw.slice(0, 2), 16);
	const g = Number.parseInt(raw.slice(2, 4), 16);
	const b = Number.parseInt(raw.slice(4, 6), 16);
	const a = raw.length === 8 ? Number.parseInt(raw.slice(6, 8), 16) / 255 : 1;
	return { r, g, b, a };
}

function compositeOver(fg: Rgba, bg: Rgba): Rgba {
	const inv = 1 - fg.a;
	return {
		r: fg.r * fg.a + bg.r * inv,
		g: fg.g * fg.a + bg.g * inv,
		b: fg.b * fg.a + bg.b * inv,
		a: 1,
	};
}

function channelLuminance(value: number): number {
	const srgb = value / 255;
	return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function relativeLuminance(color: Rgba): number {
	return (
		0.2126 * channelLuminance(color.r) +
		0.7152 * channelLuminance(color.g) +
		0.0722 * channelLuminance(color.b)
	);
}

function contrastRatio(fgHex: string, bgHex: string, baseHex?: string): number {
	const base = parseHex(baseHex ?? bgHex);
	const bg = baseHex ? compositeOver(parseHex(bgHex), base) : base;
	const fg = compositeOver(parseHex(fgHex), bg);
	const l1 = relativeLuminance(fg);
	const l2 = relativeLuminance(bg);
	const lighter = Math.max(l1, l2);
	const darker = Math.min(l1, l2);
	return (lighter + 0.05) / (darker + 0.05);
}

function readToken(section: string, variable: string): string {
	const match = new RegExp(
		`(?<=^|[\\s{;])${variable}:\\s*(?<val>#[0-9a-fA-F]{6,8});`,
		"u",
	).exec(section);
	if (!match?.groups?.val) {
		throw new Error(`CSS 토큰을 찾지 못했습니다: ${variable}`);
	}
	return match.groups.val.toLowerCase();
}

describe("Montage 디자인 토큰 CSS 계약", () => {
	it("메타데이터의 모든 컬러 토큰이 globals.css 라이트·다크 값과 일치한다", () => {
		for (const group of COLOR_TOKEN_GROUPS) {
			for (const token of group.tokens) {
				expect(readToken(lightSection, token.variable)).toBe(token.light);
				expect(readToken(darkSection, token.variable)).toBe(token.dark);
			}
		}
	});

	it("타이포그래피 메타데이터가 typography.css @utility 선언과 일치한다", () => {
		for (const item of TYPOGRAPHY_TOKENS) {
			const blockRegex = new RegExp(
				`@utility\\s+${item.className}\\s*\\{(?<body>[^}]+)\\}`,
				"u",
			);
			const body = blockRegex.exec(typographyCss)?.groups?.body ?? "";
			expect(body).toContain(`font-size: ${item.fontSize};`);
			expect(body).toContain(`line-height: ${item.lineHeight};`);
			expect(body).toContain(`letter-spacing: ${item.letterSpacing};`);
		}
	});

	it("엘리베이션과 반경 토큰이 globals.css @theme에 선언되어 있다", () => {
		for (const elev of ELEVATION_TOKENS) {
			expect(globalsCss).toContain(`${elev.token}:`);
		}
		for (const radius of RADIUS_TOKENS) {
			expect(globalsCss).toContain(`${radius.token}: ${radius.value};`);
		}
	});
});

describe("WCAG 2.2 AA 명암비 계약", () => {
	const AA_NORMAL = 4.5;
	const AA_LARGE_OR_UI = 3;

	const LIGHT_PAIRS: readonly [string, string, number, string?][] = [
		["--foreground", "--background", AA_NORMAL],
		["--foreground", "--card", AA_NORMAL],
		["--muted-foreground", "--background", AA_NORMAL],
		["--muted-foreground", "--card", AA_NORMAL],
		["--faint-foreground", "--background", AA_NORMAL],
		["--faint-foreground", "--card", AA_NORMAL],
		["--primary-foreground", "--primary", AA_NORMAL],
		["--destructive-foreground", "--destructive", AA_NORMAL],
		["--success-ink", "--success-soft", AA_NORMAL, "--card"],
		["--warning", "--warning-soft", AA_NORMAL, "--card"],
		["--destructive-ink", "--destructive-soft", AA_NORMAL, "--card"],
		["--info-ink", "--info-soft", AA_NORMAL, "--card"],
		["--ring", "--card", AA_LARGE_OR_UI],
		["--ring", "--background", AA_LARGE_OR_UI],
	];

	const DARK_PAIRS: readonly [string, string, number, string?][] = [
		["--foreground", "--background", AA_NORMAL],
		["--foreground", "--card", AA_NORMAL],
		["--foreground", "--popover", AA_NORMAL],
		["--muted-foreground", "--background", AA_NORMAL],
		["--muted-foreground", "--card", AA_NORMAL],
		["--faint-foreground", "--card", AA_NORMAL],
		["--primary-foreground", "--primary", AA_NORMAL],
		["--primary-foreground", "--primary-strong", AA_NORMAL],
		["--primary-foreground", "--primary-heavy", AA_NORMAL],
		["--destructive-foreground", "--destructive", AA_NORMAL],
		["--success-ink", "--success-soft", AA_NORMAL, "--card"],
		["--warning", "--warning-soft", AA_NORMAL, "--card"],
		["--destructive-ink", "--destructive-soft", AA_NORMAL, "--card"],
		["--info-ink", "--info-soft", AA_NORMAL, "--card"],
		["--ring", "--card", AA_LARGE_OR_UI],
		["--ring", "--background", AA_LARGE_OR_UI],
	];

	it("라이트 모드의 모든 본문·상태 조합이 WCAG AA 기준을 만족한다", () => {
		for (const [fgVar, bgVar, min, baseVar] of LIGHT_PAIRS) {
			const ratio = contrastRatio(
				readToken(lightSection, fgVar),
				readToken(lightSection, bgVar),
				baseVar ? readToken(lightSection, baseVar) : undefined,
			);
			expect(ratio, `light ${fgVar} on ${bgVar}`).toBeGreaterThanOrEqual(min);
		}
	});

	it("다크 모드의 모든 본문·상태 조합이 WCAG AA 기준을 만족한다", () => {
		for (const [fgVar, bgVar, min, baseVar] of DARK_PAIRS) {
			const ratio = contrastRatio(
				readToken(darkSection, fgVar),
				readToken(darkSection, bgVar),
				baseVar ? readToken(darkSection, baseVar) : undefined,
			);
			expect(ratio, `dark ${fgVar} on ${bgVar}`).toBeGreaterThanOrEqual(min);
		}
	});
});
