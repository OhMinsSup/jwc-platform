# apps/sms-relay

국내 고정 IP 서버(AWS Lightsail 서울)에서 Solapi 문자 발송을 대신하는 중계 서버입니다. Solapi가 국외 IP의 API 발송을 막기 때문에 둡니다. 결정 배경은 [ADR-0039](../../docs/adr/0039-sms-relay-domestic-egress.md)에 있습니다.

```mermaid
flowchart LR
  worker["apps/web Worker"] -- "POST /send (HMAC 서명)" --> relay["sms-relay"]
  relay -- "Solapi v4" --> solapi["api.solapi.com"]
```

## API

| 주소          | 서명 | 하는 일                                                                                                   |
| ------------- | ---- | --------------------------------------------------------------------------------------------------------- |
| `GET /health` | 없음 | `{ "ok": true }`                                                                                          |
| `POST /send`  | 필요 | 본문 `{ to, text, idempotencyKey? }`. 성공 `200 { messageId }`, Solapi 실패는 그 상태 코드, 연결 실패 502 |

- 서명: `@jwc/common/signed-request`. 헤더 `x-jwc-timestamp`, `x-jwc-signature`. 5분 넘게 차이 나면 401.
- 같은 `idempotencyKey`는 24시간 동안 Solapi를 다시 부르지 않고 처음 결과를 돌려줍니다(429·5xx·502는 기억하지 않음).
- 로그에는 결과 코드·걸린 시간만 남고 번호·내용·키는 남지 않습니다.

## 파일

| 파일                  | 하는 일                                      |
| --------------------- | -------------------------------------------- |
| `src/main.ts`         | 진입점: 설정 읽기, 부품 연결, HTTP 서버 시작 |
| `src/config.ts`       | 환경 변수 검증(틀린 이름만 알려 줌)          |
| `src/app.ts`          | Hono 라우트, 본문 크기 제한, 서명 확인       |
| `src/relay.ts`        | 중복 걸러 내기, Solapi 호출, 결과 정리, 기록 |
| `src/idempotency.ts`  | `node:sqlite` 결과 기억(24시간)              |
| `src/send-request.ts` | 요청 스키마와 응답 형태                      |

## 환경 변수

| 이름                | 필수   | 기본값               |
| ------------------- | ------ | -------------------- |
| `SOLAPI_API_KEY`    | 예     | —                    |
| `SOLAPI_API_SECRET` | 예     | —                    |
| `SOLAPI_SENDER`     | 예     | —                    |
| `SMS_RELAY_SECRET`  | 예     | — (32자 이상)        |
| `PORT`              | 아니오 | `8787`               |
| `DATABASE_PATH`     | 아니오 | `/data/relay.sqlite` |

## 명령

| 할 일  | 명령                                                                    |
| ------ | ----------------------------------------------------------------------- |
| 시험   | `pnpm test` (루트)                                                      |
| 빌드   | `pnpm -C apps/sms-relay build` → `dist/main.js` (의존성 포함 파일 하나) |
| 이미지 | 빌드 뒤 `docker build -t sms-relay apps/sms-relay`                      |
