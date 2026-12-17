# ADR-0039: 국내 고정 IP 문자 중계 서버(`sms-relay`)

- 상태: 채택
- 작성일: 2026-12-17
- 관련: [ADR-0009](0009-admin-sms-verification-and-two-factor.md), [ADR-0019](0019-cloudflare-worker-and-queue-names.md), [ADR-0021](0021-production-secret-sync-scripts.md)

## Problem 1-Pager

- 배경: 신청 알림 문자(큐 소비자)와 관리자 인증 문자(요청 안에서 바로 발송)는 Worker에서 `api.solapi.com/messages/v4/send`를 직접 호출한다(`apps/web/src/platform/server/solapi.ts`).
- 문제: Solapi가 전송자격인증제에 따라 **국외 IP의 API 발송을 막는다.** 2026-12-14 이후 발급한 API 키는 바로, 그 전 키는 2027-03-15부터 적용된다. Workers는 나가는 IP가 고정되지 않고 국외 IP로 잡힐 수 있다. 국외 IP 예외 신청은 고정 IP나 대역(CIDR)을 적어야 해서 Workers로는 할 수 없다.
- 목표: 키 발급일과 상관없이 문자가 국내 IP에서 나가게 한다. Solapi 키가 새어도 다른 곳에서 쓸 수 없게 한다. 같은 문자가 두 번 가지 않게 한다.
- 비목표: `apps/web`의 배포 방식(Void, Cloudflare Workers) 변경, 문자 업체 교체, 서버 여러 대로 이중화, 카카오 알림톡.
- 제약: 비용은 월 몇천 원 이하. 비밀값은 코드·로그·Terraform 상태에 평문으로 남기지 않는다. Workers의 `fetch`는 HTTP 프록시(CONNECT)를 지정할 수 없다.

## 대안

| 대안                                                        | 장점                                                       | 단점·위험                                                                            | 결정   |
| ----------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------ |
| A. 국내 고정 IP 서버에 문자 전용 중계 앱을 두고 키도 옮긴다 | 국내 IP라 차단·예외 신청과 무관. 키에 허용 IP를 걸 수 있음 | 서버 한 대를 운영해야 함. 서버가 멈추면 문자도 멈춤                                  | 채택   |
| B. Solapi에 국외 IP 예외 신청                               | 코드 변경 없음                                             | Workers에는 고정 IP가 없어 Cloudflare 대역 전체를 적어야 함. 사실상 불가능·의미 없음 | 미채택 |
| C. 2026-12-14 전에 발급한 키를 계속 사용                    | 지금 바로 동작                                             | 2027-03-15에 끝나는 임시방편                                                         | 미채택 |
| D. 범용 프록시(Squid 등)를 두고 Worker가 거쳐 나감          | 앱 코드가 거의 없음                                        | Workers `fetch`가 프록시 지정을 지원하지 않아 쓸 수 없음                             | 미채택 |

서버 업체와 관리 도구도 비교했다.

| 고른 것                              | 비교한 것                                   | 이유                                                                                                                         |
| ------------------------------------ | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| AWS Lightsail 서울(`ap-northeast-2`) | Oracle Cloud 무료 등급, Vultr 서울, 집 서버 | 고정 IP 포함 월 약 5달러, 안정적. Oracle은 무료지만 쉬는 VM 회수·자원 부족 위험이 있음                                       |
| Terraform                            | Pulumi, AWS CDK, OpenTofu                   | 문서·예제·사용자가 가장 많음. AWS(Lightsail)와 Cloudflare(Tunnel·DNS)를 한 곳에서 관리할 수 있음. CDK는 Cloudflare를 못 다룸 |

## 결정

```mermaid
flowchart LR
  worker["apps/web Worker<br/>(큐 소비자 · 관리자 인증)"] -- "HTTPS + HMAC 서명" --> tunnel["Cloudflare Tunnel"]
  tunnel --> relay["apps/sms-relay<br/>Lightsail 서울 · 고정 IP"]
  relay -- "Solapi v4 HMAC" --> solapi["api.solapi.com"]
```

### 역할 나누기

| 자리              | 하는 일                                                                                         | 비밀값                                      |
| ----------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `apps/web`        | 발송 여부(`SMS_MODE`)와 큐·재시도·발송 기록은 지금 그대로. 보내는 길만 `SMS_TRANSPORT`로 고른다 | `SMS_RELAY_URL`, `SMS_RELAY_SECRET`         |
| `apps/sms-relay`  | 서명을 확인하고, 같은 요청을 걸러 내고, Solapi를 호출한다. 다른 기능은 두지 않는다              | Solapi 키·비밀·발신번호, `SMS_RELAY_SECRET` |
| `infra/sms-relay` | Terraform: Lightsail VM, 고정 IP, 포트, Cloudflare Tunnel·DNS, cloud-init                       | Tunnel 토큰만 상태에 남는다(아래 참고)      |

### `apps/web` 변경

- `SMS_MODE`(`live`·`log`)는 "실제로 보내는가"라는 뜻을 그대로 유지한다. 발송 기록 상태(`sent`·`logged`)와 인증 문자 거절 규칙이 이 값에 묶여 있으므로 여기에 `relay`를 끼우지 않는다.
- 새 값 `SMS_TRANSPORT`(`solapi` 기본 · `relay`)로 보내는 길만 고른다. `runtime.ts`의 `smsSender()`가 표로 발송기를 고른다.
- `createRelaySender`는 이미 있는 `SmsSender` 인터페이스를 그대로 구현한다. `send`에 선택 인자 `idempotencyKey`를 더하고, 큐 알림은 지금 쓰는 `message.idempotencyKey`를 넘긴다.
- 응답 코드 뜻을 바꾸지 않는다. 중계 서버가 Solapi의 429·5xx를 그대로 돌려주고, 연결 실패는 502로 돌려준다. 그래서 `SmsSendError.retryable` 판단과 큐 재시도는 그대로다.
- 직접 호출(`SMS_TRANSPORT=solapi`)은 남겨 둔다. 개발 환경과, 2027-03-15 전까지 중계 서버 장애 때 비상용으로 쓴다.

### 중계 API

| 항목      | 내용                                                                                                                                                                                                                                                        |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 주소      | `POST /send` 본문 `{ to, text, idempotencyKey }`(키 필수), `GET /health`                                                                                                                                                                                    |
| 인증      | 헤더에 시각과 `HMAC-SHA256(SMS_RELAY_SECRET, 시각 + "\n" + 본문)`. 시각이 5분 넘게 차이 나면 거절. `@jwc/common/crypto`를 함께 쓴다                                                                                                                         |
| 중복 막기 | `idempotencyKey`를 SQLite에 24시간 기억한다. 같은 키가 다시 오면 Solapi를 부르지 않고 처음 결과를 돌려준다. 스키마·질의·마이그레이션은 Drizzle(`drizzle-orm/sqlite-proxy`로 `node:sqlite` 연결, `drizzle-kit` 마이그레이션)로 `apps/web`과 같은 도구를 쓴다 |
| 기록      | 전화번호·문자 내용·키는 로그에 남기지 않는다. 결과 코드와 걸린 시간만 남긴다                                                                                                                                                                                |

큐 알림은 이미 D1 `message_log`의 발송 선점(claim)으로 중복을 막는다. 남은 빈틈은 "Solapi는 보냈는데 응답이 끊겨 선점을 풀고 다시 보내는" 경우이고, 중계 서버의 `idempotencyKey`가 이 빈틈을 막는다. 관리자 인증 문자처럼 키가 없는 발송은 중계 발송기가 보낼 때마다 무작위 키를 붙인다. 다시 요청하면 새 키라 새 코드가 가고, 엿본 요청을 허용 시간 안에 다시 보내면 같은 키라 처음 결과만 돌아온다. 그래서 키는 필수다. `SMS_RELAY_URL`은 `https`만 받는다.

### 인프라와 비밀값

- 서버: Lightsail 서울, IPv4가 포함된 가장 작은 요금제, 고정 IP 연결. 인스턴스는 IPv4만 쓴다(듀얼 스택이면 Solapi로 가는 요청이 IPv6로 나가 허용 IP를 벗어날 수 있다). 들어오는 HTTP 포트는 열지 않는다. `cloudflared`가 바깥으로 연결해 Tunnel로만 요청을 받는다. 관리용 SSH(22)는 허용 IP를 좁혀서 연다.
- 실행: cloud-init은 Docker를 설치하고 폴더만 만든다(비밀값 없음). `infra/sms-relay/deploy.sh`가 비밀값·compose 파일을 SSH로 올리고 `cloudflared`와 `sms-relay` 컨테이너를 docker compose로 띄운다. SQLite 파일은 볼륨에 둔다.
- 이미지: GitHub Actions가 `apps/sms-relay` 이미지를 빌드해 GHCR에 올린다. 인프라 변경(Terraform)과 앱 배포(이미지 교체)를 나눈다.
- Terraform 상태: 비공개·암호화 S3 버킷, `use_lockfile`로 잠금(DynamoDB 없음). 상태에는 Terraform이 만드는 Tunnel 토큰만 남고, 앱 비밀값은 넣지 않는다.
- 앱 비밀값: Lightsail VM에는 IAM 역할을 붙일 수 없어 SSM에서 읽으려면 또 다른 키가 필요하다. 그래서 [ADR-0021](0021-production-secret-sync-scripts.md)처럼 배포 담당자 컴퓨터의 `config/env/production/sms-relay/.env`(Git 제외, 권한 `600`)를 원본으로 두고, 스크립트가 SSH로 VM에 올린다. 값은 출력하지 않는다.
- Solapi 키에는 "허용 IP = Lightsail 고정 IP"를 건다(`terraform output`으로 확인).

## 영향

- 관리자 인증 문자가 중계 서버에 기대게 된다. 서버가 멈추면 관리자 로그인이 막히므로 `/health` 점검과 `sms.failed` 알림을 함께 둔다. 큐 알림은 재시도로 버틴다.
- 운영할 대상이 하나 늘어난다: VM 보안 업데이트(Ubuntu 자동 보안 업데이트 켜기), 이미지 갱신, 월 약 5달러.
- 문서: [배포와 운영 안내](../guides/deploy.md#6-문자-중계-서버-배포와-운영)에 중계 서버 배포·운영 절차, [구조 한눈에](../architecture.md)에 중계 서버, [보안과 비밀값](../rules/security.md)과 `config/env/README.md`에 새 비밀값 파일을 더한다.
- 저장소에 `apps/sms-relay`(Node, Hono)와 `infra/sms-relay`(Terraform)가 생긴다. `apps/sms-relay`도 이 저장소의 크기·배럴 금지·테스트 규칙을 따른다.

## 검증 계획

| 대상                | 방법                                                                                                                                                                                                                |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createRelaySender` | 먼저 실패하는 테스트: 서명 헤더, `idempotencyKey` 전달, 429·5xx·502는 재시도, 4xx는 재시도 안 함                                                                                                                    |
| 발송기 고르기       | `SMS_TRANSPORT` 표: `solapi`·`relay`, 필요한 값이 빠지면 오류, `SMS_MODE=log`이면 어느 길이든 실제 발송 안 함                                                                                                       |
| `apps/sms-relay`    | 서명 틀림·시각 초과는 401, 같은 키 두 번이면 Solapi 한 번만 호출, 로그에 번호·내용 없음. Solapi는 가짜 `fetch`로 대신                                                                                               |
| `infra/sms-relay`   | CI에서 `terraform fmt -check`, `terraform validate`. 실제 `apply`는 배포 담당자가 로컬에서 한다                                                                                                                     |
| 실제 발송           | 스테이징은 두지 않는다. 운영 중계 서버를 띄운 뒤 로컬 개발 서버가 그 서버를 거쳐 국내 번호로 한 통 보내게 해 받아 보고, 그다음 운영 Worker를 `SMS_TRANSPORT=relay`로 바꾼다. AI 자동 검증은 실제 발송을 하지 않는다 |
