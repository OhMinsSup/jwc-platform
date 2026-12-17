# apps/sms-relay

국내 고정 IP 서버(AWS Lightsail 서울)에서 Solapi 문자 발송을 대신하는 중계 서버입니다. Solapi가 국외 IP의 API 발송을 막기 때문에 둡니다. 결정 기록: [ADR-0039](../../docs/adr/0039-sms-relay-domestic-egress.md). 요청·응답 계약은 [`@jwc/sms/relay`](../../packages/sms/README.md)에 있습니다.

```mermaid
flowchart LR
  worker["apps/web Worker"] -- "POST /send (HMAC 서명)" --> relay["sms-relay"]
  relay -- "Solapi v4 (10초 제한)" --> solapi["api.solapi.com"]
```

## 계층

`apps/web`과 같은 방향으로 나눕니다. 화살표는 "왼쪽이 오른쪽을 씀"이고, `domain/`의 순수성은 루트 `vite.config.ts` 린트가 막습니다.

```mermaid
flowchart LR
  main["main.ts (조립)"] --> http["http/ (라우트·크기 제한·서명)"]
  main --> platform["platform/ (설정·로그·종료)"]
  http --> server["server/ (유스케이스·SQLite·Solapi 호출)"]
  server --> domain["domain/ (계약·판단 표, 순수)"]
  http --> domain
```

| 파일                          | 하는 일                                                                        |
| ----------------------------- | ------------------------------------------------------------------------------ |
| `src/main.ts`                 | 조립 지점: 환경 변수 읽기, 부품 연결, 서버 시작, 신호 처리                     |
| `src/domain/upstream.ts`      | Solapi 결과 → 중계 응답·기억 여부 판단 표                                      |
| `src/server/relay.ts`         | 유스케이스: 기억한 결과 → 진행 중인 같은 요청 합치기 → 호출 → 기억 → 기록      |
| `src/server/upstream-call.ts` | Solapi 한 번 부르기 (10초 시간 제한, 실패 본문 버리기)                         |
| `src/server/idempotency.ts`   | 결과 기억(24시간, Drizzle 질의, 상태 확인용 `ping`)                            |
| `src/server/db/schema.ts`     | SQLite 스키마(Drizzle): `replies` 표 하나                                      |
| `src/server/db/sqlite.ts`     | `node:sqlite` 파일을 `drizzle-orm/sqlite-proxy`로 연결, WAL, 마이그레이션 적용 |
| `drizzle/`                    | `drizzle-kit generate`로 만든 SQL 마이그레이션 (이미지에 함께 담음)            |
| `src/http/app.ts`             | 라우트, 오류 경계(500 한 문장 + 오류 이름만 기록)                              |
| `src/http/middleware.ts`      | 요청 id, 읽는 도중 차단하는 크기 제한(8KB), 서명 확인                          |
| `src/platform/config.ts`      | 환경 변수 검증 (틀린 이름만 알려 줌)                                           |
| `src/platform/log.ts`         | 로그 이벤트 카탈로그 (이벤트별 허용 필드를 타입으로 고정, 한 줄 JSON)          |
| `src/platform/lifecycle.ts`   | 정상 종료: 새 연결 막기 → 진행 중 발송 기다리기(최대 15초) → DB 닫기           |

## API

| 주소          | 서명 | 응답                                                                                   |
| ------------- | ---- | -------------------------------------------------------------------------------------- |
| `GET /health` | 없음 | SQLite에 질의할 수 있으면 `200 { ok: true }`, 아니면 `503`                             |
| `POST /send`  | 필요 | 본문 `{ to, text, idempotencyKey }`(키 필수), 선택 헤더 `x-request-id`. 결과는 아래 표 |

| 상황                        | 상태                | 같은 키로 다시 오면        |
| --------------------------- | ------------------- | -------------------------- |
| 발송 성공                   | 200 `{ messageId }` | 처음 결과 (Solapi 안 부름) |
| Solapi 거절 (4xx, 429 제외) | 그 상태 그대로      | 처음 결과                  |
| Solapi 429·5xx              | 그 상태 그대로      | 다시 보냄                  |
| Solapi에 닿지 못함          | 502                 | 다시 보냄                  |
| 10초 안에 응답 없음         | 504                 | 다시 보냄                  |
| 서명 없음·틀림·5분 넘음     | 401                 | —                          |
| 본문 형식 틀림 / 8KB 넘음   | 400 / 413           | —                          |

로그에는 결과 코드·걸린 시간·요청 id만 남고 번호·내용·키는 남지 않습니다.

## 환경 변수

| 이름                | 필수   | 기본값               |
| ------------------- | ------ | -------------------- |
| `SOLAPI_API_KEY`    | 예     | —                    |
| `SOLAPI_API_SECRET` | 예     | —                    |
| `SOLAPI_SENDER`     | 예     | —                    |
| `SMS_RELAY_SECRET`  | 예     | — (32자 이상)        |
| `PORT`              | 아니오 | `8787`               |
| `DATABASE_PATH`     | 아니오 | `/data/relay.sqlite` |

## 이미지

저장소 루트를 빌드 문맥으로 씁니다. 빌드는 이미지 안에서 끝나므로 미리 `pnpm build`할 필요가 없습니다.

```sh
docker build -f apps/sms-relay/Dockerfile -t sms-relay .
```

| 단계      | 기반             | 남기는 것                                                                 |
| --------- | ---------------- | ------------------------------------------------------------------------- |
| `build`   | `node:24-slim`   | 이 앱과 의존 워크스페이스만 설치 → `dist/main.js` 파일 하나               |
| `node`    | `node:24-alpine` | `strip`한 `node` 실행 파일                                                |
| `runtime` | `alpine:3.22`    | `node` + `libstdc++` + `dist/main.js` + `drizzle/`, 사용자 `relay`(10001) |

이미지 크기(arm64): 압축 안 함 173MB, gzip 49MB.

실행 예 (루트 파일 시스템 읽기 전용, 쓰기는 `/data`만):

```sh
docker run --read-only -v relay-data:/data --env-file config/env/production/sms-relay/.env -p 8787:8787 sms-relay
```

컨테이너 `stop` 유예 시간은 정상 종료 한도(15초)보다 길게 둡니다(compose `stop_grace_period: 20s`).

## 명령

| 할 일               | 명령                                                                |
| ------------------- | ------------------------------------------------------------------- |
| 시험                | `pnpm test` (루트)                                                  |
| 빌드                | `pnpm -C apps/sms-relay build` → `dist/main.js` (로컬 확인용)       |
| 마이그레이션 만들기 | 스키마를 바꾼 뒤 `pnpm -C apps/sms-relay db:generate --name <이름>` |
