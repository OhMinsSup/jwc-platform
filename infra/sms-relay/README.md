# infra/sms-relay

문자 중계 서버([`apps/sms-relay`](../../apps/sms-relay/README.md))를 돌리는 국내 고정 IP 서버를 Terraform으로 관리합니다. 결정 배경은 [ADR-0039](../../docs/adr/0039-sms-relay-domestic-egress.md)에 있습니다. 처음 준비부터 장애 대응까지의 절차는 [개발·배포·운영 안내](../../docs/guides/deploy.md#6-문자-중계-서버-배포와-운영)에 있습니다.

```mermaid
flowchart LR
  worker["Worker (SMS_TRANSPORT=relay)"] -- "https://relay_hostname" --> edge["Cloudflare"]
  edge -- Tunnel --> tunnel["cloudflared 컨테이너"]
  subgraph vm["Lightsail 서울 · 고정 IPv4"]
    tunnel -- "http://relay:8787" --> relay["sms-relay 컨테이너"]
  end
  relay -- "고정 IP에서 나감" --> solapi["Solapi"]
```

## 만드는 것

| 파일            | 리소스                                                                                                      |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| `lightsail.tf`  | SSH 키, 인스턴스(IPv4만), 고정 IP, 들어오는 포트(SSH 22 하나, 허용 CIDR만)                                  |
| `tunnel.tf`     | Cloudflare Tunnel(원격 설정), 들어오는 규칙(`relay_hostname` → `relay:8787`, 나머지 404), DNS CNAME(프록시) |
| `outputs.tf`    | `static_ip`(Solapi 허용 IP), `relay_url`(Worker `SMS_RELAY_URL`), `ssh_target`, `tunnel_token`(민감)        |
| `cloud-init.sh` | 첫 부팅: 스왑 1GB, Docker·compose, 자동 보안 업데이트, `/opt/sms-relay` 폴더                                |
| `compose.yaml`  | VM에서 도는 두 컨테이너(`relay`, `tunnel`): 읽기 전용, 권한 모두 제거, 로그 크기 제한                       |
| `terraform.sh`  | `pnpm sms-relay:*`가 부르는 terraform 실행기: Cloudflare 토큰 파일을 읽어 넘김(출력 안 함)                  |
| `deploy.sh`     | 앱 배포: AWS API에서 받은 호스트 키로만 SSH 연결, 비밀값·compose 파일을 올리고 이미지를 바꿔 띄운다         |

들어오는 HTTP 포트가 없어 요청은 Tunnel로만 들어옵니다. 인스턴스는 IPv4만 씁니다. 듀얼 스택이면 Solapi로 가는 요청이 IPv6로 나가 고정 IP 허용 목록을 벗어날 수 있습니다.

## 준비

| 항목                | 어디에                                                                                                                                                                                                                |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AWS 자격 증명       | `AWS_PROFILE` 등 표준 방식. Lightsail과 상태 버킷 권한                                                                                                                                                                |
| AWS CLI v2          | `deploy.sh`가 `aws lightsail get-instance-access-details`로 서버의 SSH 호스트 키를 받는다 (권한 `lightsail:GetInstanceAccessDetails`)                                                                                 |
| Cloudflare API 토큰 | 환경 변수 `CLOUDFLARE_API_TOKEN`, 비어 있으면 `terraform.sh`가 `~/.config/jwc/cloudflare-api-token`(권한 600, 다른 경로는 `CLOUDFLARE_API_TOKEN_FILE`)에서 읽음. 권한: 계정 `Cloudflare Tunnel` 편집, 영역 `DNS` 편집 |
| 상태 버킷           | `backend.hcl.example` → `backend.hcl` (비공개·암호화 S3, `use_lockfile`)                                                                                                                                              |
| 변수 값             | `terraform.tfvars.example` → `terraform.tfvars`                                                                                                                                                                       |
| 앱 비밀값           | `config/env/production/sms-relay/.env.example` → `.env`, `chmod 600`                                                                                                                                                  |

`backend.hcl`, `terraform.tfvars`, 상태 파일, 앱 비밀값 파일은 Git에 넣지 않습니다.

## 명령

```bash
# 저장소 루트에서. 뒤에 붙인 인자는 terraform·deploy.sh에 그대로 넘어간다
pnpm sms-relay:init                 # terraform init -backend-config=backend.hcl
pnpm sms-relay:plan
pnpm sms-relay:apply
pnpm sms-relay:output static_ip     # Solapi API 키의 허용 IP에 등록
pnpm sms-relay:output relay_url     # Worker SMS_RELAY_URL
pnpm sms-relay:apply -var allow_lightsail_browser_ssh=true   # 새 인스턴스만: 브라우저 SSH로 한 번 접속해 호스트 키 기록
pnpm sms-relay:apply                                          # 브라우저 SSH 다시 닫기
pnpm sms-relay:deploy               # 이미지 latest로 배포 (되돌리기: pnpm sms-relay:deploy sha-xxxxxxx)
```

- 이미지는 `.github/workflows/sms-relay.yml`이 main에 들어온 커밋마다 `ghcr.io/ohminssup/jwc-platform/sms-relay`에 `sha-<7자리>`와 `latest`로 올립니다. VM은 로그인 없이 받으므로 GHCR 패키지 공개 범위를 Public으로 둡니다.
- `cloud-init.sh`나 `blueprint_id`를 바꾸면 인스턴스를 새로 만듭니다. 고정 IP는 그대로이고, SQLite(24시간 중복 막기 기록)는 비어서 시작합니다. 새 인스턴스에는 호스트 키를 다시 기록하고 `pnpm sms-relay:deploy`를 실행합니다.
- `cloud-init.sh`는 Lightsail이 `/bin/sh`(dash)로 실행하므로 POSIX sh 문법만 씁니다(`terraform test`가 확인합니다).

## 검증

- `terraform fmt -check -recursive`, `terraform validate`, `terraform test`(`tests/relay.tftest.hcl`, 가짜 공급자라 자격 증명이 필요 없습니다). CI의 `sms-relay` 워크플로가 같은 검사를 돌립니다.
- 실제 `apply`와 `deploy.sh`는 배포 담당자가 로컬에서 실행합니다. AI 자동 검증은 실행하지 않습니다.
