---
title: 로컬 보안 검사 안내
about: pnpm security(audit·OSV·Semgrep CE·GuardDog), Socket Firewall 설치 보호, 선택 Snyk 실행 절차
scope: ["scripts/security/**"]
read_when: 의존성 취약점·정적 보안 분석·패키지 악성 코드 검사를 로컬에서 실행할 때
---

# 로컬 보안 검사 안내

> 다루는 것: 무인증 로컬 보안 스캐너 준비·실행(`pnpm security`), 보고서 해석, Socket Firewall과 선택 Snyk 사용법.
> 언제 읽나: 의존성을 올리거나 배포 전 로컬 보안 점검을 실행할 때.
> 함께 볼 문서: [보안과 비밀값 규칙](../rules/security.md), [ADR-0027](../adr/0027-local-security-scans.md), [SECURITY.md](../../SECURITY.md).

## 요약

- `pnpm security`는 계정·API 토큰 없이 **audit → OSV → Semgrep CE → GuardDog** 4개 검사를 순차 실행합니다(CI·`pnpm verify`와 분리).
- Python 도구는 `pnpm security:setup`으로 `.cache/security-tools` 가상 환경에만 설치하고 버전은 `scripts/security/requirements.txt`에 고정합니다.
- 실행 결과는 `.cache/security/reports/run-*`(Git 제외)에 저장되며 실제 `.env`나 개발자 인증 환경은 전달하지 않습니다.
- 설치 전 악성 패키지 차단은 `pnpm security:install`(Socket Firewall Free), 선택 유료/인증 스캔은 `pnpm security:snyk`를 사용합니다.

## 준비

Node 24, pnpm 10, Python 3.10+, OSV-Scanner v2(`brew install osv-scanner`)가 필요합니다.

```bash
pnpm install --frozen-lockfile
pnpm security:setup
```

## 검사 명령

| 명령                      | 검사 범위                                                                                |
| ------------------------- | ---------------------------------------------------------------------------------------- |
| `pnpm security`           | 아래 4개 검사 순차 실행 (앞 검사가 실패해도 끝까지 실행)                                 |
| `pnpm security:audit`     | lockfile의 알려진 npm 취약점                                                             |
| `pnpm security:osv`       | lockfile을 OSV 취약점 DB와 대조                                                          |
| `pnpm security:code`      | `apps/web/src`, `packages`, `tooling` 소스를 Semgrep CE `p/security-audit` 규칙으로 분석 |
| `pnpm security:malware`   | 현재 플랫폼에 설치된 외부 패키지 소스를 GuardDog 기본 규칙으로 병렬 분석(4 프로세스)     |
| `pnpm security:install`   | `sfw pnpm install --frozen-lockfile` (Socket Firewall Free 설치 전 차단)                 |
| `pnpm security:snyk:auth` | 선택: Snyk 브라우저 인증                                                                 |
| `pnpm security:snyk`      | 선택: Snyk 프로젝트 스캔                                                                 |

특정 외부 패키지만 다시 검사할 때:

```bash
pnpm security:malware --package esbuild
```

## 보고서와 실패 기준

- 종료 코드 `0`만 통과입니다. 탐지, 도구 미설치, 타임아웃(패키지당 3분), 결과 형식 오류는 모두 실패로 처리합니다.
- GuardDog 기본 규칙은 정상 패키지의 capability도 보고하므로 탐지 결과를 사람이 검토한 뒤 조치합니다(경고 무시·자동 수정 미포함).
- 보고서 디렉터리(`.cache/security/reports/run-*`)는 코드 조각을 포함할 수 있으므로 Git에 커밋하지 않습니다.

## 관련 파일

| 파일                                                                         | 무엇                       |
| ---------------------------------------------------------------------------- | -------------------------- |
| [scripts/security/requirements.txt](../../scripts/security/requirements.txt) | Python 보안 도구 고정 버전 |
| [docs/rules/security.md](../rules/security.md)                               | 보안·비밀값 불변 규칙      |
| [docs/adr/0027-local-security-scans.md](../adr/0027-local-security-scans.md) | 로컬 보안 스캔 도입 결정   |
