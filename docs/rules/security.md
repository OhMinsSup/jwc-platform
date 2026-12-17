---
title: 보안과 비밀값
about: 환경별 비밀값 격리, 입력 검증·암호화, HTTP 경계 보안(@jwc/security), 관리자 인증, 로컬 보안 스캔 규칙
scope:
  [
    "config/env/**",
    "apps/web/env.ts",
    "apps/web/src/platform/server/security/**",
    "apps/web/src/features/admin-access/**",
    "packages/security/**",
    "scripts/security/**",
  ]
read_when: 환경 변수, 비밀값, 인증·권한, 속도 제한·CSP·Turnstile, 보안 검사를 다룰 때
---

# 보안과 비밀값

> 다루는 것: 비밀값 취급 금지 원칙, 환경 디렉터리 분리, HTTP 경계 보안, 관리자 인증과 암호화 규칙.
> 언제 읽나: 인증·권한·속도 제한·CSP·환경 변수·보안 검사를 다룰 때.
> 함께 볼 문서: [비밀값 관리 안내](../guides/secrets.md), [로컬 보안 검사 안내](../guides/security-scanning.md), [SECURITY.md](../../SECURITY.md).

## 요약

- 코드·로그·문서·티켓에 비밀값(토큰·키·쿠키·개인정보)을 절대 남기지 않습니다.
- AI 자동 검증은 `config/env/test/defaults.env`·`config/env/performance/.dev.vars`(공개 더미)만 사용하며, 실제 `config/env/development/.env`와 운영 자격 증명을 읽거나 출력하지 않습니다.
- 모든 외부 입력은 경계에서 Zod로 검증·정규화하고, D1은 파라미터화 쿼리만 사용하며, 큐 payload는 `DATA_KEY`(HKDF 파생 키)로 AES-GCM 암호화합니다.
- HTTP 요청 판정·CSP·보안 헤더·고정 창 속도 제한·Turnstile 검증은 `@jwc/security` 엔진과 `apps/web/src/platform/server/security/policy.ts` 표로 관리합니다.

## 환경 파일 격리

| 구분           | 경로                                   | Git 포함 | 용도                                          |
| -------------- | -------------------------------------- | -------- | --------------------------------------------- |
| 개발 (실제 값) | `config/env/development/.env`          | 제외     | 개발자 로컬 `pnpm dev`·`with-env` 전용        |
| E2E (더미)     | `config/env/test/defaults.env`         | 포함     | `pnpm test:e2e`, CI·AI 자동 검증              |
| 성능 (더미)    | `config/env/performance/.dev.vars`     | 포함     | `pnpm test:performance` (로컬 단독)           |
| 운영 (실제 값) | `config/env/production/.env`           | 제외     | `pnpm env:sync`로 Worker Secrets 동기화       |
| 중계 서버 운영 | `config/env/production/sms-relay/.env` | 제외     | `infra/sms-relay/deploy.sh`가 SSH로 VM에 올림 |

- `.gitignore`만으로 접근이 격리됐다고 보고하지 않습니다(평문 dotenv 파일 접근 차단은 별도 OS 사용자·컨테이너 경계가 필요).
- 환경 변수 스키마는 `apps/web/env.ts` 한 곳에서 선언하며 비밀값에는 `default`를 두지 않습니다. 중계 서버는 따로 배포되므로 자기 스키마(`apps/sms-relay/src/platform/config.ts`)를 둡니다.

## 경계 보안과 관리자 접근

| 경계        | 규칙                                                                                            | 자리                                                               |
| ----------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| 요청·헤더   | 본문 크기 상한, 교차 출처(Origin) 차단, CSP·개인정보 헤더(`createHeaderPolicy`)                 | `packages/security/src/`, `apps/web/src/platform/server/security/` |
| 속도 제한   | 규칙 표 + `@jwc/db/rate-limit` 고정 창 카운터 + IP/전화번호 HMAC 해시(원문 미저장)              | `apps/web/src/platform/server/security/rate-limit.ts`              |
| Turnstile   | `TURNSTILE_SITE_KEY`·`SECRET_KEY` 둘 다 설정되면 공개 제출 검증 필수(장애 시 통과 금지)         | `packages/security/src/turnstile.ts`                               |
| 관리자 인증 | 허용 목록(`ADMIN_EMAILS`·`ADMIN_PHONES`) + 일회용 초대(해시만 저장) + SMS 6자리(5분·3회) + TOTP | `apps/web/src/features/admin-access/`                              |
| 암호화·해시 | 마스터 `DATA_KEY`에서 HKDF로 용도별 키 파생(식별 해시 · 큐 AES-GCM 암호화)                      | `packages/common/src/crypto.ts`, `runtime.ts`                      |

## 관련 파일

| 파일                                                               | 무엇                       |
| ------------------------------------------------------------------ | -------------------------- |
| [config/env/README.md](../../config/env/README.md)                 | 환경 파일 목록과 주입 방식 |
| [apps/web/env.ts](../../apps/web/env.ts)                           | Void 환경 변수 스키마      |
| [packages/security/README.md](../../packages/security/README.md)   | `@jwc/security` 엔진 개요  |
| [docs/guides/secrets.md](../guides/secrets.md)                     | 비밀값 준비·이전·복구 절차 |
| [docs/guides/security-scanning.md](../guides/security-scanning.md) | 로컬 보안 스캐너 실행 절차 |
