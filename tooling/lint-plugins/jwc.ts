import { definePlugin, defineRule } from "vite-plus/lint/plugins";
import type { ESTree } from "vite-plus/lint/plugins";

/**
 * 이 레포 전용 Oxlint JS 플러그인 (vite.config.ts의 lint.jsPlugins).
 *
 * 1) jwc/no-reexport: 배럴 파일과 재노출을 막는다 (ADR-0007).
 *    모든 심볼은 정의한 파일에서 바로 import한다.
 * 2) jwc/no-arbitrary-design-tokens: 디자인 시스템 거버넌스 (ADR-0030, DESIGN.md).
 *    JSX/스타일 문자열에 임의 글꼴 크기(text-[15px]), 임의 자간(tracking-[-0.02em]),
 *    하드코딩 HEX 색상 유틸리티(bg-[#...], text-[#...], border-[#...])를 쓰지 못하게 막는다.
 */

const REEXPORT_MESSAGE =
	"재노출 금지: 정의한 파일에서 직접 import하도록 바꾼다 (배럴/re-export 금지, ADR-0007)";

const ARBITRARY_TOKEN_PATTERN =
	/(?:^|[\s:"'`])(?:[a-z0-9-]+:)*(?:text-\[\d+(?:\.\d+)?(?:px|rem|em)\]|tracking-\[[^\]]+\]|(?:bg|text|border|ring|fill|stroke)-\[#[0-9a-fA-F]{3,8}\])(?=$|[\s"'`])/u;

const DESIGN_TOKEN_MESSAGE =
	"임의 디자인 값 금지: Montage 타이포(type-*)와 시맨틱 색 토큰(@jwc/ui/globals.css)을 사용한다 (DESIGN.md, ADR-0030)";

function localName(specifier: ESTree.ExportSpecifier): string | null {
	return specifier.local.type === "Identifier" ? specifier.local.name : null;
}

const noReexport = defineRule({
	meta: {
		type: "problem",
		docs: { description: "배럴 파일과 재노출을 금지한다" },
	},
	create(context) {
		/** 이 파일이 import한 지역 이름 */
		const imported = new Set<string>();
		return {
			ImportDeclaration(node) {
				for (const specifier of node.specifiers) {
					imported.add(specifier.local.name);
				}
			},
			ExportAllDeclaration(node) {
				context.report({ node, message: REEXPORT_MESSAGE });
			},
			ExportNamedDeclaration(node) {
				if (node.source !== null) {
					context.report({ node, message: REEXPORT_MESSAGE });
					return;
				}
				for (const specifier of node.specifiers) {
					const name = localName(specifier);
					if (name !== null && imported.has(name)) {
						context.report({ node: specifier, message: REEXPORT_MESSAGE });
					}
				}
			},
			ExportDefaultDeclaration(node) {
				const { declaration } = node;
				if (
					declaration.type === "Identifier" &&
					imported.has(declaration.name)
				) {
					context.report({ node, message: REEXPORT_MESSAGE });
				}
			},
		};
	},
});

const noArbitraryDesignTokens = defineRule({
	meta: {
		type: "problem",
		docs: {
			description:
				"임의 글꼴 크기·자간·하드코딩 HEX 색상 Tailwind 유틸리티 사용을 금지한다",
		},
	},
	create(context) {
		function inspectText(node: ESTree.Node, text: string) {
			if (ARBITRARY_TOKEN_PATTERN.test(text)) {
				context.report({ node, message: DESIGN_TOKEN_MESSAGE });
			}
		}
		return {
			Literal(node) {
				if (typeof node.value === "string") {
					inspectText(node, node.value);
				}
			},
			TemplateElement(node) {
				inspectText(node, node.value.raw);
			},
		};
	},
});

export default definePlugin({
	meta: { name: "jwc" },
	rules: {
		"no-reexport": noReexport,
		"no-arbitrary-design-tokens": noArbitraryDesignTokens,
	},
});
