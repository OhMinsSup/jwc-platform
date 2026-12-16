---
title: 편집기 설정 안내
about: VS Code와 Zed에서 TypeScript 7 네이티브 LSP, Oxc(Vite+), Tailwind CSS 4 자동완성과 공통 작업 설정
scope: [".vscode/**", ".zed/**"]
read_when: VS Code 또는 Zed에서 처음 저장소를 열거나 타입·린트·Tailwind 언어 서버가 어긋날 때
---

# 편집기 설정 안내

> 다루는 것: VS Code · Zed의 TypeScript 7(`tsgo`), Vite+ Oxc, Tailwind CSS 4 설정과 공통 작업 실행 방법.
> 언제 읽나: 편집기에서 저장소를 처음 열거나 타입·포맷·자동완성이 CLI와 다를 때.
> 함께 볼 문서: [작업 흐름 규칙](../rules/workflow.md), [README.md](../../README.md).

## 요약

- 반드시 **저장소 루트**를 프로젝트로 엽니다(`apps/web`만 열면 루트 설정과 `vite.config.ts`를 읽지 못함).
- 두 편집기 모두 설치된 **TypeScript 7 네이티브 LSP**와 루트 **Vite+(Oxc)** 설정을 직접 사용하도록 맞춰 CLI(`pnpm check`·`pnpm typecheck`)와 진단을 일치시킵니다.
- 처음 열었을 때 `void/*` 또는 `.void/tsconfig.json` 오류가 보이면 `pnpm -C apps/web codegen` 후 언어 서버를 재시작합니다.
- `codegen`·`dev`·`test:e2e`·`test:performance`는 공유 `.void/` 상태를 쓰므로 동시에 실행하지 않습니다.

## 최초 준비

```bash
nvm use
pnpm install --frozen-lockfile
pnpm -C apps/web codegen
```

## VS Code와 Zed 설정 비교

| 항목            | VS Code (`.vscode/`)                                                | Zed (`.zed/`)                                                  |
| --------------- | ------------------------------------------------------------------- | -------------------------------------------------------------- |
| 권장 확장       | Vite Plus Extension Pack, TypeScript 7 (`native-preview`), Tailwind | `oxc`, TypeScript Language Server (`tsgo` / `typescript-ls`)   |
| TypeScript LSP  | `js/ts.experimental.useTsgo: true`, SDK `node_modules/typescript`   | `./node_modules/typescript/bin/tsc --lsp --stdio` (`vtsls` 끔) |
| 린트·포맷       | Oxc가 루트 `vite.config.ts` 감지 (저장 시 포맷 + `safe_fix`만)      | `vp lint --lsp` / `vp fmt --lsp`                               |
| Tailwind 진입점 | `apps/web/src/styles.css` (`@jwc/ui`·`@jwc/ui-patterns` 토큰 포함)  | 동일                                                           |
| 재시작 명령     | `Developer: Reload Window`, `TypeScript: Restart Server`            | `editor: restart language server`                              |

- Windows에서 Zed를 열 때는 사용자 설정에서 `typescript-ls.binary`를 Node 경로 + `node_modules/typescript/lib/tsc.js --lsp --stdio`로 지정합니다.
- VS Code **Tasks: Run Task**, Zed **task: spawn**에서 `JWC:` 프리셋 작업(타입 생성·검사·테스트·개발 서버)을 실행할 수 있습니다.

## 관련 파일

| 파일                                                                             | 무엇                             |
| -------------------------------------------------------------------------------- | -------------------------------- |
| [vite.config.ts](../../vite.config.ts)                                           | Oxfmt·Oxlint·tsrs 단일 설정 원본 |
| [apps/web/test/editor-config.test.ts](../../apps/web/test/editor-config.test.ts) | VS Code·Zed 설정 계약 테스트     |
| [docs/rules/workflow.md](../rules/workflow.md)                                   | 정적 검사·포맷·타입 검증 규칙    |
