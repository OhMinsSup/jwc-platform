# `@jwc/sms`

문자 발송 seam과 그 어댑터, 그리고 Worker와 중계 서버([`apps/sms-relay`](../../apps/sms-relay/README.md)) 사이의 요청·응답 계약입니다. Cloudflare Workers와 Node 양쪽에서 동작합니다.

## 모듈 구성

| 경로              | 역할                                                                                                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@jwc/sms/sender` | `SmsSender`(`send(to, text, { idempotencyKey?, requestId? })`), `SmsSendError(retryable)`, 어댑터 `createSolapiSender`·`createRelaySender`·`loggingSender` |
| `@jwc/sms/relay`  | 중계 요청·응답 스키마(`SendRequestSchema`, `RelayReplyBodySchema`), 경로·헤더 이름, 재시도 상태 규칙(`isRetryableStatus`: 429·5xx)                         |

```mermaid
flowchart LR
  caller["호출자 (큐 · 인증 · 신청 내역 찾기)"] --> seam["SmsSender"]
  seam --> solapi["createSolapiSender → @jwc/solapi"]
  seam --> relay["createRelaySender → POST /send (서명)"]
  seam --> log["loggingSender"]
```

## 실패 규칙

| 상황                                   | `SmsSendError.retryable`    |
| -------------------------------------- | --------------------------- |
| 429·5xx (중계 서버의 502·504 포함)     | `true`                      |
| 그 밖의 4xx (거절·서명 틀림·형식 틀림) | `false`                     |
| 연결 실패·시간 초과                    | `true`                      |
| 2xx인데 본문을 못 읽음                 | 실패 아님 (`messageId: ""`) |

시간 제한: Solapi 직접 10초, 중계 서버 15초(중계 서버 안의 Solapi 10초보다 길게).

## 규칙

- 번호·내용·키를 로그로 남기지 않습니다(이 패키지는 로그를 쓰지 않습니다).
- 중계 요청에는 `idempotencyKey`가 늘 붙습니다. 호출자가 주지 않으면 `createRelaySender`가 보낼 때마다 무작위 키를 붙여, 엿본 요청을 서명 허용 시간(5분) 안에 다시 보내도 문자가 한 번만 나갑니다.
- 어느 어댑터를 쓸지는 앱이 정합니다(`apps/web/src/platform/server/sms-transport.ts`).

## 검증

- `pnpm test` (루트, `vite.config.ts`의 `test.projects`에 포함)
