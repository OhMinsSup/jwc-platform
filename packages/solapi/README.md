# `@jwc/solapi`

Solapi 문자 발송 v4 REST 클라이언트입니다. SDK가 Node 전용이라 `fetch`와 Web Crypto로 직접 부르며, Cloudflare Workers와 Node 양쪽에서 동작합니다. Worker의 직접 발송과 [`apps/sms-relay`](../../apps/sms-relay) 중계 서버가 함께 씁니다([ADR-0039](../../docs/adr/0039-sms-relay-domestic-egress.md)).

## 모듈 구성

| 경로                 | 역할                                                                                             |
| -------------------- | ------------------------------------------------------------------------------------------------ |
| `@jwc/solapi/client` | `createSolapiClient`(HMAC-SHA256 인증 헤더, 키 재사용, 응답을 해석하지 않고 반환), `messageIdOf` |

## 규칙

- 응답 상태를 해석하지 않습니다. 재시도 판단은 부르는 쪽이 정합니다.
- 번호·내용·키를 로그로 남기지 않습니다(이 패키지는 로그를 쓰지 않습니다).

## 검증

- `pnpm test` (루트, `vite.config.ts`의 `test.projects`에 포함)
