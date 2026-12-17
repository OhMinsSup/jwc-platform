---
title: 개발·배포·운영 안내
about: 작업 환경 선택, 로컬 개발과 D1 Studio, DB 변경, 최초·반복 배포, 일상 운영과 장애 복구, 문자 중계 서버 배포·운영 절차
scope:
  ["apps/web/**", "config/env/**", "apps/sms-relay/**", "infra/sms-relay/**"]
read_when: 로컬 개발 서버를 띄우거나 운영 배포·장애 대응·복구를 수행할 때
---

# 개발·배포·운영 안내

> 다루는 것: 작업 환경 선택, 로컬 개발·DB 조회, 스키마 변경, 최초·반복 배포, 일상 운영과 장애·복구, 문자 중계 서버 배포·운영 절차.
> 언제 읽나: 로컬 개발을 시작하거나 Cloudflare Workers·문자 중계 서버 배포·운영 점검·복구를 수행할 때.
> 함께 볼 문서: [배포와 운영 규칙](../rules/deploy.md), [비밀값 관리 안내](secrets.md), [DB와 저장소 규칙](../rules/database.md).

## 요약

- 개발은 `pnpm dev`(`config/env/development/.env`), 자동 검증은 `pnpm verify`·`pnpm test:e2e`(`config/env/test/defaults.env`), 성능은 `pnpm test:performance`(`config/env/performance/.dev.vars`), 운영은 `pnpm deploy:production`(`config/env/production/.env` → Worker Secrets)을 사용합니다.
- 응답 원본은 Google Sheets(개발/검증은 `memory`), 폼 정의·응답 키·인증·감사는 D1입니다.
- 운영 배포 전 `pnpm verify`, `pnpm -C apps/web build`, `pnpm test:e2e` 통과를 확인하고, 비밀값 변경 시 `pnpm deploy:production`, 코드만 배포할 때는 `pnpm run deploy`를 실행합니다.
- Worker 코드, D1, Google Sheets, `DATA_KEY`는 복구 대상과 절차가 다르므로 사고 시 각각 확인합니다.
- 운영 문자는 국내 고정 IP의 문자 중계 서버를 거쳐 나갑니다. 중계 서버는 Worker와 따로 `pnpm sms-relay:apply`(인프라)와 `pnpm sms-relay:deploy`(앱)로 배포합니다([6절](#6-문자-중계-서버-배포와-운영)).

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

## 6. 문자 중계 서버 배포와 운영

Solapi는 국외 IP에서 오는 API 발송을 막고, Workers에는 고정 IP가 없습니다. 그래서 운영 문자는 국내 고정 IP 서버의 중계 서버를 거칩니다([ADR-0039](../adr/0039-sms-relay-domestic-egress.md)). 인프라 구성은 [infra/sms-relay](../../infra/sms-relay/README.md), 앱 API는 [apps/sms-relay](../../apps/sms-relay/README.md)에 있습니다.

```mermaid
flowchart LR
  worker["Worker (SMS_TRANSPORT=relay)"] -- "https://relay_hostname" --> tunnel["Cloudflare Tunnel"]
  tunnel --> cloudflared["cloudflared 컨테이너"]
  cloudflared -- "http://relay:8787" --> relay["relay 컨테이너 (Lightsail 서울)"]
  relay -- "고정 IPv4에서 나감" --> solapi["Solapi"]
```

| 단계                    | 하는 곳                 | 명령·도구                               |
| ----------------------- | ----------------------- | --------------------------------------- |
| 이미지 빌드·GHCR 올리기 | GitHub Actions (main)   | `.github/workflows/sms-relay.yml`       |
| 인프라 만들기·바꾸기    | 배포 담당자 컴퓨터      | `pnpm sms-relay:apply`                  |
| 앱·비밀값 배포          | 배포 담당자 컴퓨터 → VM | `infra/sms-relay/deploy.sh [태그]`      |
| 실제 발송 확인          | 배포 담당자 휴대전화    | 국내 번호로 한 통 받기 (AI는 하지 않음) |

### 6.1 처음 한 번 하는 준비

명령은 저장소 루트에서 실행합니다. `pnpm sms-relay:*` 스크립트가 `infra/sms-relay`에서 `terraform`(`terraform.sh`)과 `deploy.sh`를 부르고, 뒤에 붙인 인자는 그대로 넘깁니다.

| 스크립트                | 하는 일                                                            |
| ----------------------- | ------------------------------------------------------------------ |
| `pnpm sms-relay:init`   | `terraform init -backend-config=backend.hcl`                       |
| `pnpm sms-relay:plan`   | `terraform plan`                                                   |
| `pnpm sms-relay:apply`  | `terraform apply`                                                  |
| `pnpm sms-relay:output` | `terraform output` (예: `pnpm -s sms-relay:output -raw static_ip`) |
| `pnpm sms-relay:deploy` | `deploy.sh` (예: `pnpm sms-relay:deploy sha-xxxxxxx`)              |

1. AWS CLI v2를 설치하고 자격 증명(`AWS_PROFILE` 등)을 준비합니다. `deploy.sh`가 `aws lightsail get-instance-access-details`로 서버의 SSH 호스트 키를 받기 때문에 필요합니다. 권한은 Lightsail, 상태 버킷 읽기·쓰기, `lightsail:GetInstanceAccessDetails`가 필요합니다.
2. Terraform 상태를 둘 S3 버킷을 `ap-northeast-2`에 만듭니다. 공개 접근을 모두 막고 기본 암호화를 켭니다. 잠금은 `use_lockfile`로 하므로 DynamoDB는 필요 없습니다.
3. 예시 파일을 복사해 채웁니다. 두 파일 모두 Git에 넣지 않습니다. 두 파일에 AWS 프로필을 적어 두면 `terraform`과 `deploy.sh`를 쓸 때 `AWS_PROFILE`을 따로 export하지 않아도 됩니다.

   | 원본                       | 만들 파일          | 채울 값                                                                                                                   |
   | -------------------------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------- |
   | `backend.hcl.example`      | `backend.hcl`      | 상태 버킷 이름, (선택) AWS 프로필                                                                                         |
   | `terraform.tfvars.example` | `terraform.tfvars` | (선택) `aws_profile`, SSH 공개 키 한 줄, 내 IP CIDR(`/32`, `0.0.0.0/0`은 거절), Cloudflare 계정·영역 id, `relay_hostname` |

4. Cloudflare API 토큰을 만듭니다. 권한은 계정 `Cloudflare Tunnel` 편집, 영역 `DNS` 편집 두 가지이고, 리소스는 그 계정과 영역 하나로 좁히고, IP 제한과 만료일을 둡니다. 토큰은 저장소 밖 파일 `~/.config/jwc/cloudflare-api-token`(권한 `600`)에 둡니다. `terraform.sh`는 `CLOUDFLARE_API_TOKEN`이 비어 있을 때 이 파일을 읽고(다른 경로는 `CLOUDFLARE_API_TOKEN_FILE`), 권한이 `600`이 아니면 멈춥니다. 아래처럼 토큰을 복사한 뒤 실행하면 화면에 남지 않습니다.
5. 기본 요금제(`nano_3_0`)가 서울에 있는지 확인합니다. 없으면 `terraform.tfvars`에 `bundle_id`로 IPv4가 포함된 가장 작은 요금제를 적습니다.

```bash
mkdir -p ~/.config/jwc
umask 077; pbpaste | tr -d ' \r\n' > ~/.config/jwc/cloudflare-api-token
cp -n infra/sms-relay/backend.hcl.example infra/sms-relay/backend.hcl
cp -n infra/sms-relay/terraform.tfvars.example infra/sms-relay/terraform.tfvars
aws lightsail get-bundles --region ap-northeast-2 --query 'bundles[].bundleId'
```

### 6.2 첫 배포

1. 중계 서버 코드를 main에 push하거나 PR을 병합해 `sms-relay` 워크플로가 이미지를 올리게 합니다(`sha-<7자리>`, `latest`).
2. GitHub의 패키지 설정에서 `jwc-platform/sms-relay` 패키지의 공개 범위를 Public으로 바꿉니다. VM은 로그인 없이 이미지를 받습니다. 저장소가 공개여도 패키지는 비공개로 만들어질 수 있습니다.
3. 인프라를 만듭니다.

   ```bash
   pnpm sms-relay:init
   pnpm sms-relay:plan
   pnpm sms-relay:apply
   pnpm sms-relay:output static_ip
   pnpm sms-relay:output relay_url
   ```

4. `static_ip` 주소를 Solapi 콘솔에서 API 키의 허용 IP에 등록합니다.
5. 서버의 SSH 호스트 키를 Lightsail에 기록합니다. `deploy.sh`는 이 키와 맞는 서버에만 접속하는데, 키는 Lightsail 브라우저 SSH로 한 번 접속해야 기록됩니다. 브라우저 SSH는 이때만 잠깐 엽니다.

   ```bash
   pnpm sms-relay:apply -var allow_lightsail_browser_ssh=true
   # Lightsail 콘솔 → 인스턴스 → "SSH를 사용하여 연결"로 한 번 접속한 뒤 창을 닫습니다
   pnpm sms-relay:apply
   ```

6. 중계 서버 비밀값을 채우고 배포합니다. `SMS_RELAY_SECRET`은 32자 이상(예: `openssl rand -hex 32`)이고, Worker에도 같은 값을 넣습니다.

   ```bash
   cp -n config/env/production/sms-relay/.env.example config/env/production/sms-relay/.env
   chmod 600 config/env/production/sms-relay/.env
   pnpm sms-relay:deploy
   curl -fsS "$(pnpm -s sms-relay:output -raw relay_url)/health"   # {"ok":true}
   ```

7. Worker를 바꾸기 전에 한 통 받아 봅니다. 로컬 `config/env/development/.env`에 잠시 `SMS_MODE=live`, `SMS_TRANSPORT=relay`, 운영 `SMS_RELAY_URL`·`SMS_RELAY_SECRET`을 넣고 `pnpm dev`를 띄웁니다. `pnpm -C apps/web db:seed-admin`으로 만든 관리자로 `/admin/forgot-password`에서 인증 문자를 요청해, `ADMIN_PHONES`의 국내 번호로 받는지 확인합니다. 확인이 끝나면 개발용 값을 원래대로 돌립니다.
8. 운영 Worker 값(`config/env/production/.env`)에 아래 세 값을 넣고 올립니다. 그 뒤 관리자 인증 문자 한 통으로 다시 확인합니다.

   | 키                 | 값                           |
   | ------------------ | ---------------------------- |
   | `SMS_TRANSPORT`    | `relay`                      |
   | `SMS_RELAY_URL`    | `terraform output relay_url` |
   | `SMS_RELAY_SECRET` | 중계 서버 `.env`와 같은 값   |

   ```bash
   pnpm env:sync
   pnpm -C apps/web exec void env check --remote
   ```

### 6.3 반복 배포와 되돌리기

코드를 바꿨을 때의 기본 순서입니다. 이미지가 다 올라가기 전에 배포하면 이전 `latest`가 그대로 배포되므로 2번을 건너뛰지 않습니다.

```bash
git push origin main                                  # 1) main에 병합
gh run list --workflow sms-relay --limit 1            # 2) 이미지 워크플로 성공 확인 (진행 중이면 gh run watch)
pnpm sms-relay:deploy                                 # 3) latest 이미지로 배포
curl -fsS https://sms-relay.veloss-todo.uk/health     # 4) {"ok":true}
```

`pnpm sms-relay:deploy`는 비밀값 파일을 확인하고, AWS에서 받은 호스트 키로만 서버에 접속해 비밀값·Tunnel 토큰·compose 파일을 올린 뒤, 이미지를 받아 컨테이너가 healthy가 될 때까지(최대 90초) 기다립니다. 끝에 `배포 끝: <이미지> → <서버>`가 나오면 성공입니다.

| 할 일              | 순서                                                                                                                                                                                                                                |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 앱 코드 배포       | main에 병합 → 워크플로가 이미지를 올림 → `pnpm sms-relay:deploy` (`latest`)                                                                                                                                                         |
| 되돌리기           | GHCR에서 이전 `sha-xxxxxxx` 태그를 찾아 `pnpm sms-relay:deploy sha-xxxxxxx`                                                                                                                                                         |
| 비밀값만 바꾸기    | `config/env/production/sms-relay/.env` 수정 → `pnpm sms-relay:deploy`                                                                                                                                                               |
| 비밀 공유값 바꾸기 | `SMS_RELAY_SECRET`은 중계 서버(`pnpm sms-relay:deploy`)와 Worker(`pnpm env:sync`)를 이어서 함께 바꿈                                                                                                                                |
| 인프라 바꾸기      | `pnpm sms-relay:plan`으로 바뀌는 리소스를 읽은 뒤 `pnpm sms-relay:apply`. 인스턴스가 새로 만들어지면 호스트 키를 기록([6.2](#62-첫-배포)의 5번)하고 `pnpm sms-relay:deploy`                                                         |
| DB 스키마 바꾸기   | `apps/sms-relay/src/server/db/schema.ts` 수정 → `pnpm -C apps/sms-relay db:generate --name <이름>` → 만든 SQL 검토·`pnpm test` → main 병합 → `pnpm sms-relay:deploy`. 중계 서버가 시작할 때 적용하지 않은 마이그레이션만 적용합니다 |

| Worker와 함께 바꾸기 | 중계 서버를 먼저 배포합니다. 새 중계 서버가 이전 Worker의 요청도 받게 만든 뒤 Worker(`pnpm deploy:production`)를 배포해야 문자가 끊기지 않습니다 |
| 집 IP가 바뀜 | SSH가 막혀 배포가 실패합니다. `terraform.tfvars`의 `ssh_allowed_cidrs`를 고치고 `pnpm sms-relay:apply` |

`deploy.sh`는 `.env` 권한이 `600`이 아니거나 필수 값이 비어 있으면 멈추고, 값은 출력하지 않습니다. 이전 이미지로 되돌려도 이미 적용한 마이그레이션은 되돌아가지 않으므로, 표·열을 지우는 마이그레이션은 이전 코드가 그 표·열 없이도 돌 때만 넣습니다.

### 6.4 운영과 장애 대응

```bash
curl -fsS https://<relay_hostname>/health
ssh "$(pnpm -s sms-relay:output -raw ssh_target)" 'cd /opt/sms-relay && docker compose ps && docker compose logs --tail 100 relay'
```

| 상황                     | 확인·대응                                                                                                                                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 상태 확인                | `/health`가 `200 {"ok":true}`면 정상, `503`이면 SQLite 문제입니다. 로그는 `docker compose logs`로 봅니다. 결과 코드·걸린 시간·요청 id만 있고 번호·내용·키는 없습니다                                                                 |
| 중계 서버가 멈춤         | 관리자 인증 문자가 막히고, 큐 알림은 재시도로 버팁니다. `docker compose ps`·로그 확인 뒤 `pnpm sms-relay:deploy`로 다시 띄웁니다                                                                                                     |
| 비상 우회                | 2027-03-15 전이고 2026-12-14 전에 발급한 Solapi 키가 있으면 Worker를 `SMS_TRANSPORT=solapi`로 바꾸고 `pnpm env:sync`. 그 뒤에는 쓸 수 없습니다                                                                                       |
| Solapi 401·403           | 허용 IP 문제일 가능성이 큽니다. Solapi 키의 허용 IP가 `pnpm sms-relay:output static_ip`와 같은지, 중계 서버 `.env`의 키·비밀이 맞는지 확인하고 `pnpm sms-relay:deploy`                                                               |
| 중계 서버가 401을 돌려줌 | Worker와 중계 서버의 `SMS_RELAY_SECRET`이 다르거나, 시각이 5분 넘게 차이 납니다                                                                                                                                                      |
| 호스트 키 미기록 오류    | 새 인스턴스는 Lightsail 브라우저 SSH로 한 번 접속해야 호스트 키가 기록됩니다. 기다려도 생기지 않으니 [6.2](#62-첫-배포)의 5번을 따릅니다                                                                                             |
| SSH 연결 안 됨           | 내 IP가 바뀌었으면 `terraform.tfvars`의 `ssh_allowed_cidrs`를 고치고 `pnpm sms-relay:apply`                                                                                                                                          |
| 인스턴스를 새로 만들 때  | `cloud-init.sh`나 `blueprint_id`를 바꾸면 인스턴스가 새로 생깁니다. 고정 IP는 그대로지만 SQLite(24시간 중복 막기 기록)는 비어서 시작합니다. 호스트 키를 다시 기록하고([6.2](#62-첫-배포)의 5번) `pnpm sms-relay:deploy`를 실행합니다 |
| Tunnel 토큰 교체         | `pnpm sms-relay:apply -replace=cloudflare_zero_trust_tunnel_cloudflared.relay`로 Tunnel을 새로 만들고(DNS도 함께 바뀜) `pnpm sms-relay:deploy`로 새 토큰을 올립니다. 그동안 문자가 잠시 멈춥니다                                     |
| VM 보안 업데이트         | cloud-init이 Ubuntu 자동 보안 업데이트를 켭니다. 커널 업데이트 뒤에는 Lightsail 콘솔에서 다시 시작합니다(컨테이너는 `unless-stopped`로 다시 뜸)                                                                                      |

## 관련 파일

| 파일                                                         | 무엇                              |
| ------------------------------------------------------------ | --------------------------------- |
| [docs/rules/deploy.md](../rules/deploy.md)                   | 배포 설정 계약과 롤백 원칙        |
| [docs/guides/secrets.md](secrets.md)                         | 환경별 비밀값 준비·이전·복구      |
| [apps/web/void.config.ts](../../apps/web/void.config.ts)     | Cloudflare Workers·큐·도메인 설정 |
| [config/env/README.md](../../config/env/README.md)           | 환경 파일 목록                    |
| [infra/sms-relay/README.md](../../infra/sms-relay/README.md) | 문자 중계 서버 인프라 구성        |
| [apps/sms-relay/README.md](../../apps/sms-relay/README.md)   | 문자 중계 서버 API·환경 변수      |
