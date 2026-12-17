---
title: 개발·배포·운영 안내
about: 작업 환경 선택, 로컬 개발과 D1 Studio, DB 변경, 최초·반복 배포, 일상 운영과 장애 복구 절차
scope: ["apps/web/**", "config/env/**"]
read_when: 로컬 개발 서버를 띄우거나 운영 배포·장애 대응·복구를 수행할 때
---

# 개발·배포·운영 안내

> 다루는 것: 작업 환경 선택, 로컬 개발·DB 조회, 스키마 변경, 최초·반복 배포, 일상 운영과 장애·복구 절차.
> 언제 읽나: 로컬 개발을 시작하거나 Cloudflare Workers 배포·운영 점검·복구를 수행할 때.
> 함께 볼 문서: [배포와 운영 규칙](../rules/deploy.md), [비밀값 관리 안내](secrets.md), [DB와 저장소 규칙](../rules/database.md).

## 요약

- 개발은 `pnpm dev`(`config/env/development/.env`), 자동 검증은 `pnpm verify`·`pnpm test:e2e`(`config/env/test/defaults.env`), 성능은 `pnpm test:performance`(`config/env/performance/.dev.vars`), 운영은 `pnpm deploy:production`(`config/env/production/.env` → Worker Secrets)을 사용합니다.
- 응답 원본은 Google Sheets(개발/검증은 `memory`), 폼 정의·응답 키·인증·감사는 D1입니다.
- 운영 배포 전 `pnpm verify`, `pnpm -C apps/web build`, `pnpm test:e2e` 통과를 확인하고, 비밀값 변경 시 `pnpm deploy:production`, 코드만 배포할 때는 `pnpm run deploy`를 실행합니다.
- Worker 코드, D1, Google Sheets, `DATA_KEY`는 복구 대상과 절차가 다르므로 사고 시 각각 확인합니다.

## 1. 작업 환경 선택

| 환경       | 실행·검증 명령           | 설정 공급원                                       | 외부 서비스·데이터                          | 담당                            |
| ---------- | ------------------------ | ------------------------------------------------- | ------------------------------------------- | ------------------------------- |
| 개발       | `pnpm dev`               | `config/env/development/.env`를 dotenv-cli로 주입 | 별도 개발용 Sheets·Solapi 계정으로 검증     | 실제 키 접근 권한이 있는 개발자 |
| 자동 검증  | `pnpm verify`, 웹 빌드   | 독립 테스트 fixture                               | 가짜 클라이언트, 메모리 응답, `node:sqlite` | 개발자·GitHub Actions           |
| E2E 테스트 | `pnpm test:e2e`          | `config/env/test/defaults.env`                    | E2E 전용 D1과 메모리 응답                   | 개발자·CI                       |
| 성능 검사  | `pnpm test:performance`  | `config/env/performance/.dev.vars`                | 성능 전용 D1과 더미 데이터                  | 개발자(로컬 전용)               |
| 운영       | `pnpm deploy:production` | `config/env/production/.env` → Worker Secrets     | 운영 D1·Sheets·SMS                          | 배포 권한이 있는 운영자         |

## 2. 로컬 개발 시작

Node 24(`.nvmrc`)와 `package.json`의 `packageManager`(pnpm 10)를 사용합니다. 저장소 루트에서 실행합니다.

```bash
pnpm install --frozen-lockfile
pnpm -C apps/web codegen
pnpm -C apps/web with-env void db migrate
pnpm dev
```

`http://localhost:5173`에서 확인합니다. 실제 연동 설정은 `config/env/development/.env` 한 곳에 두고 앱 루트에는 `.env`를 만들지 않습니다.

| 작업                   | 명령                                                                                           | 비고                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| 개발 설정 검증         | `pnpm -C apps/web with-env void env check`                                                     | 개발용 `.env` 검사 (AI 자동 검증에서 사용 금지) |
| 로컬 D1 Drizzle Studio | `pnpm -C apps/web with-env void db studio`                                                     | 일반 개발용 로컬 D1 조회·편집                   |
| 로컬 개발 관리자 시드  | `pnpm -C apps/web db:seed-admin`                                                               | SMS 인증 완료 관리자 1명 생성 (로컬 전용)       |
| 원격 D1 조회           | `pnpm -C apps/web exec void db execute --remote 'SELECT id, slug, status FROM forms LIMIT 20'` | 배포 대상 설정 필요                             |

## 3. DB 스키마 변경 절차

1. `packages/db/src/schema/`의 도메인 스키마를 변경합니다(새 테이블이면 `apps/web/db/schema.ts` 진입 브릿지에도 named export 추가).
2. `pnpm -C apps/web with-env:test void db generate`로 SQL을 생성합니다.
3. `apps/web/db/migrations/`의 SQL을 읽고 삭제·데이터 복사·인덱스·이전 코드 호환성을 검토합니다.
4. `pnpm verify`, `pnpm -C apps/web build`, `pnpm test:e2e`로 검증합니다. 운영 적용은 `void deploy` 단계에서 수행합니다.

## 4. 최초 운영 배포와 반복 배포

```bash
# 1) 최초 1회: Cloudflare 대상 연결
pnpm -C apps/web exec void connect --platform cloudflare
pnpm -C apps/web exec void cloudflare status

# 2) 운영 값 준비 (Git 제외, 권한 600)
cp -n config/env/production/.env.example config/env/production/.env
chmod 600 config/env/production/.env
pnpm env:sync
pnpm -C apps/web exec void secret list
pnpm -C apps/web exec void env check --remote

# 3) 검증 후 배포
pnpm verify
pnpm -C apps/web build
pnpm test:e2e
pnpm deploy:production   # 비밀값 변경 없으면 pnpm run deploy
pnpm -C apps/web exec void project status
```

최초 배포 후 확인:

1. `ADMIN_EMAILS`·`ADMIN_PHONES`·`SMS_MODE=live`를 확인합니다. 문자는 `SMS_TRANSPORT=relay`면 `SMS_RELAY_URL`(`https` 주소)·`SMS_RELAY_SECRET`(중계 서버와 같은 값), `solapi`면 Solapi 키가 필요합니다. Solapi는 국외 IP 발송을 막으므로 운영은 `relay`를 씁니다([apps/sms-relay](../../apps/sms-relay/README.md)).
2. 웹푸시를 사용할 경우 `npx web-push generate-vapid-keys`로 생성한 `VAPID_PUBLIC_KEY`·`VAPID_PRIVATE_KEY`와 `PUSH_MODE=live`가 등록됐는지 확인합니다([비밀값 관리 안내](secrets.md#웹푸시-vapid-키-생성)).
3. 계정이 0개이고 `ADMIN_SIGNUP_ENABLED=true`인 상태에서 `/admin/signup`으로 최초 관리자를 가입하고 TOTP를 등록합니다.
4. 완료 후 `ADMIN_SIGNUP_ENABLED=false`로 닫고, 이후 관리자는 초대 코드로 가입시킵니다.
5. 확인용 폼 생성·발행 후 공개 제출·수정·납입 변경·SMS·웹푸시 수신·로그(개인정보 미노출)를 점검합니다.

## 5. 일상 운영·장애 대응·롤백

```bash
pnpm -C apps/web exec void project status
pnpm -C apps/web exec void project logs
```

| 상황             | 확인·대응                                                                                                          |
| ---------------- | ------------------------------------------------------------------------------------------------------------------ |
| 제출 실패        | 공개 폼 상태·마감 시각, 속도 제한·Turnstile, Google Sheets 권한·할당량·오류 확인                                   |
| 문자 미수신      | 인증 문자인지 큐 알림인지 구분, `SMS_MODE`·`SMS_TRANSPORT`·중계 서버 `/health`·Solapi 잔액·발신번호·발송 기록 확인 |
| SMS 큐 적체·실패 | `sms.failed`·`sms.receipt_record_failed`, 큐 재시도, D1 `message_log`·Solapi 대조                                  |
| 납입 상태 불일치 | 원본 Google Sheets 셀과 관리자 조회 대조(D1에는 납입 값을 저장하지 않음)                                           |
| 키 유출          | 자격 증명 폐기·교체 및 영향 조사                                                                                   |

| 복구 대상     | 방법                                                                                  | 주의 사항                                       |
| ------------- | ------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Worker 코드   | `pnpm -C apps/web exec void project rollback`                                         | 이전 코드와 현재 D1 스키마 호환성 확인          |
| D1            | `pnpm -C apps/web exec void db restore --bookmark '<bookmark>' --platform cloudflare` | 복구 시점 이후 쓰기 소실, Sheets와 대조 필요    |
| Google Sheets | 시트 버전 기록 또는 별도 백업 복구                                                    | D1 `submission_keys`와 함께 대조                |
| `DATA_KEY`    | 안전한 복구 사본에서 원래 키 복원                                                     | 새 키로 바꾸면 기존 암호문·HMAC과 호환되지 않음 |

## 관련 파일

| 파일                                                     | 무엇                              |
| -------------------------------------------------------- | --------------------------------- |
| [docs/rules/deploy.md](../rules/deploy.md)               | 배포 설정 계약과 롤백 원칙        |
| [docs/guides/secrets.md](secrets.md)                     | 환경별 비밀값 준비·이전·복구      |
| [apps/web/void.config.ts](../../apps/web/void.config.ts) | Cloudflare Workers·큐·도메인 설정 |
| [config/env/README.md](../../config/env/README.md)       | 환경 파일 목록                    |
