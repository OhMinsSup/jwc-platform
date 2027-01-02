---
title: 배포와 운영
about: Void(Cloudflare Workers) 배포 설정, Worker Secrets 동기화, Custom Domain, 큐·크론, 롤백과 복구 규칙
scope:
  [
    "apps/web/void.config.ts",
    "apps/web/void.lock.json",
    "apps/web/server.ts",
    "apps/web/queues/**",
    "apps/web/crons/**",
    ".github/workflows/**",
    "infra/**",
  ]
read_when: 배포 설정, Worker 이름·도메인·큐·크론, CI 워크플로, 운영 롤백을 다룰 때
---

# 배포와 운영

> 다루는 것: Cloudflare Workers(Void) 배포 설정 계약, Secret 동기화, 큐·크론, 롤백·복구 원칙.
> 언제 읽나: 배포 설정이나 CI를 바꾸거나 운영 배포·장애 대응을 준비할 때.
> 함께 볼 문서: [개발·배포·운영 안내](../guides/deploy.md), [보안과 비밀값](security.md), [DB와 저장소](database.md).

## 요약

- 운영 배포는 **Void CLI(`void deploy`)** 로 Cloudflare Workers에 직접 배포합니다. 현재 CI(`.github/workflows/ci.yml`)는 검증(`pnpm verify` · `build` · `test:e2e`)만 수행하며 자동 배포는 하지 않습니다.
- 문자 중계 서버는 Worker와 따로 배포합니다([ADR-0039](../adr/0039-sms-relay-domestic-egress.md)). 인프라는 `infra/sms-relay`(Terraform), 이미지는 `.github/workflows/sms-relay.yml`이 main에서 GHCR에 올립니다. `terraform apply`와 `infra/sms-relay/deploy.sh`는 배포 담당자가 로컬에서 실행하고, CI는 Terraform 검사·시험과 이미지 빌드만 합니다. 절차는 [개발·배포·운영 안내](../guides/deploy.md#6-문자-중계-서버-배포와-운영)를 따릅니다.
- Worker 이름(`jwc-form`), 엔트리(`./server.ts`), Custom Domain(`veloss-todo.uk`), `workers_dev: false`, `preview_urls: true`, SMS 큐 바인딩은 `apps/web/void.config.ts`에 코드로 고정합니다.
- 운영 비밀값은 `pnpm env:sync`(`void secret sync`)로만 올리며, 개발용 `development/.env`를 운영에 올리는 스크립트는 두지 않습니다.
- `void deploy`는 마이그레이션이 없는 Drizzle 스키마 드리프트를 감지하면 배포를 중단합니다.

## 배포 흐름

```mermaid
flowchart LR
  ci["pnpm verify · build · test:e2e"] --> sync["pnpm env:sync (production/.env → Worker Secrets)"]
  sync --> deploy["pnpm run deploy (vp run -F web --no-cache deploy)"]
  deploy --> drift["Void 스키마 드리프트 검사 · 원격 D1 마이그레이션 · Worker 업로드"]
```

## 배포 설정 계약 (`apps/web/test/deployment-config.test.ts`가 검증)

| 항목           | 값                                                   | 이유                                                                        |
| -------------- | ---------------------------------------------------- | --------------------------------------------------------------------------- |
| Worker 이름    | `jwc-form`                                           | Secret 등록 대상과 큐 자동 생성 이름(`jwc-form-sms`) 일치                   |
| 진입점         | `./server.ts`                                        | `fetch` 담당. 큐·크론은 배포 때 Void 래퍼가 핸들러에 직접 연결              |
| 공개 도메인    | `veloss-todo.uk` (`custom_domain: true`)             | `workers_dev: false`, 배포 전 준비 확인용 `preview_urls: true`              |
| SMS 큐         | `jwc-form-sms` (배치 5, 재시도 5, 지연 60초)         | `src/platform/server/queue-config.ts` 단일 소스                             |
| 웹푸시 큐      | `jwc-form-push` (배치 20, 재시도 3, 지연 30초)       | `src/platform/server/queue-config.ts` 단일 소스                             |
| 정리 크론      | `30 0 * * *` (매일 00:30 UTC = 한국 09:30, DST 없음) | `crons/maintenance.ts`에서 만료 속도 제한 카운터 삭제                       |
| 입금 확인 크론 | `0 */3 * * *` (3시간마다)                            | `crons/payment-push-sync.ts`에서 시트에 직접 표시한 납입을 찾아 웹푸시 발송 |

## 롤백과 데이터 복구 원칙

- **코드·D1·Google Sheets·운영 키는 복구 대상이 다릅니다**: Worker 롤백(`void project rollback`)은 D1 마이그레이션을 되돌리지 않고, D1 복구(`void db restore --bookmark …`)는 Sheets 원본을 되돌리지 않습니다.
- 루트에서 배포만 실행할 때는 `pnpm deploy`(pnpm 내장 명령)가 아니라 **`pnpm run deploy`** 를 사용합니다.

## 관련 파일

| 파일                                                                                     | 무엇                                 |
| ---------------------------------------------------------------------------------------- | ------------------------------------ |
| [apps/web/void.config.ts](../../apps/web/void.config.ts)                                 | Cloudflare Workers·큐·도메인 설정    |
| [apps/web/server.ts](../../apps/web/server.ts)                                           | 운영 워커 통합 진입점                |
| [apps/web/test/deployment-config.test.ts](../../apps/web/test/deployment-config.test.ts) | 배포·큐 이름 계약 테스트             |
| [docs/guides/deploy.md](../guides/deploy.md)                                             | 상세 개발·배포·장애 대응 절차        |
| [infra/sms-relay/README.md](../../infra/sms-relay/README.md)                             | 문자 중계 서버 인프라·배포           |
| [.github/workflows/sms-relay.yml](../../.github/workflows/sms-relay.yml)                 | 중계 서버 Terraform 검사·이미지 빌드 |
