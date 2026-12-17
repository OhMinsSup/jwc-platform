---
title: 비밀값 관리 안내
about: 로컬·테스트·성능·운영 환경 파일 주입 방식, 비밀값 격리, 로그인 점검과 운영 동기화 절차
scope: ["config/env/**", "apps/web/env.ts"]
read_when: 개발·운영 환경 변수를 준비하거나 비밀값 이전·복구를 수행할 때
---

# 비밀값 관리 안내

> 다루는 것: `dotenv-cli` 기반 환경 파일 주입, 비밀값 없는 자동 검증, 운영 Worker Secrets 동기화와 권한 관리.
> 언제 읽나: 새 컴퓨터에서 개발 환경을 세팅하거나 운영 키를 동기화·복구할 때.
> 함께 볼 문서: [보안과 비밀값 규칙](../rules/security.md), [개발·배포·운영 안내](deploy.md), [config/env/README.md](../../config/env/README.md).

## 요약

- 로컬은 `dotenv --no-expand -o -e <파일> --`로 환경 파일을 주입하고, 운영은 Cloudflare Worker Secrets(`pnpm env:sync`)를 사용합니다.
- 개발용 실제 값은 `config/env/development/.env`(Git 제외, 권한 `600`), 운영용 실제 값은 `config/env/production/.env`(Git 제외, 권한 `600`)에만 둡니다.
- AI·CI 자동 검증은 공개 더미 파일(`test/defaults.env`, `performance/.dev.vars`)만 사용하며 `pnpm dev`·`with-env`·`preview`는 실행하지 않습니다.
- `.gitignore`는 Git 추적만 막을 뿐 로컬 파일 접근을 차단하지 않으므로 실제 격리는 별도 OS 사용자·컨테이너가 필요합니다.

## 명령별 환경 파일

| 명령                               | 읽는 파일                          | 용도                              |
| ---------------------------------- | ---------------------------------- | --------------------------------- |
| `pnpm dev`                         | `config/env/development/.env`      | 로컬 개발                         |
| `pnpm -C apps/web with-env <명령>` | `config/env/development/.env`      | 개발 설정을 사용하는 DB·설정 작업 |
| `pnpm test:e2e`                    | `config/env/test/defaults.env`     | 공개 더미 값으로 E2E 검증         |
| `pnpm test:performance`            | `config/env/performance/.dev.vars` | 공개 더미 값으로 성능 검증        |
| `pnpm env:sync`                    | `config/env/production/.env`       | 운영 Worker Secrets 동기화        |

- `-o` 옵션은 상속된 셸 환경변수를 파일 값으로 덮어쓰고, `--no-expand`는 값 안의 `$` 문자를 보존합니다.
- 앱 루트 `apps/web/.env`나 `.env.*`는 별도로 만들지 않습니다.

## 개발용 설정 준비

```bash
cp -n config/env/development/.env.example config/env/development/.env
chmod 600 config/env/development/.env
pnpm -C apps/web codegen
pnpm -C apps/web with-env void db migrate
pnpm dev
```

관리자 로그인 후 화면이 열리지 않을 때 확인할 것:

- `ADMIN_EMAILS`와 `ADMIN_PHONES`(`이메일=휴대전화번호`)가 짝을 이루는지 확인합니다.
- 접속 주소가 `SITE_URL`의 호스트·포트와 일치하는지 확인합니다(`localhost`와 `127.0.0.1`을 섞지 않음).
- 휴대전화 SMS 인증과 TOTP 등록을 마쳐야 관리자 콘솔에 진입할 수 있습니다.

## 비밀값 없는 자동 검증

```bash
pnpm verify
pnpm test:e2e
pnpm test:performance
```

## 운영 비밀값 동기화

```bash
cp -n config/env/production/.env.example config/env/production/.env
chmod 600 config/env/production/.env
pnpm env:sync            # production/.env → Worker Secrets
pnpm deploy:production   # env:sync 성공 후 void deploy
```

- `DATA_KEY` 등 운영 키의 복구 사본은 안전한 외부 저장소에 별도 보관합니다.
- `config/env/archive/`에 보관된 과거 암호화 파일은 현재 스크립트가 읽지 않습니다.

## 웹푸시 VAPID 키 생성

웹푸시 알림을 켜려면 P-256 VAPID 키 쌍(`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`)을 생성해 환경 파일에 채웁니다.

```bash
npx web-push generate-vapid-keys
```

- 출력된 `Public Key`는 `VAPID_PUBLIC_KEY`, `Private Key`는 `VAPID_PRIVATE_KEY`에 넣습니다.
- `VAPID_SUBJECT`는 `mailto:…` 또는 `https://…` 형식이며 비우면 `SITE_URL`을 사용합니다.
- 개발 환경은 `PUSH_MODE=log`(로그만 기록), 운영 환경은 `PUSH_MODE=live`로 설정한 뒤 `pnpm env:sync`로 Worker Secrets에 올립니다.
- 공개 키·비밀 키 중 하나라도 비어 있으면 웹푸시 알림 카드와 발송 기능이 자동으로 비활성화됩니다.

## 관련 파일

| 파일                                                                                     | 무엇                  |
| ---------------------------------------------------------------------------------------- | --------------------- |
| [apps/web/env.ts](../../apps/web/env.ts)                                                 | 환경 변수 스키마      |
| [apps/web/src/platform/server/runtime.ts](../../apps/web/src/platform/server/runtime.ts) | 서버 환경 읽기 경계   |
| [config/env/README.md](../../config/env/README.md)                                       | 환경 디렉터리 목록    |
| [docs/rules/security.md](../rules/security.md)                                           | 보안·비밀값 불변 규칙 |
