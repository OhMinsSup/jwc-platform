#!/usr/bin/env bash
# 중계 서버 앱 배포: 비밀값·compose 파일을 SSH로 올리고 이미지를 바꿔 띄운다.
#   infra/sms-relay/deploy.sh [이미지 태그]   (기본 latest, 되돌릴 때는 sha-xxxxxxx)
# 값은 화면에 출력하지 않는다. Terraform apply가 끝난 뒤에 실행한다.
# 서버의 SSH 호스트 키는 AWS API(Lightsail)에서 받아 그 키와 맞을 때만 연결한다.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$here/../.." && pwd)
secrets="$root/config/env/production/sms-relay/.env"
image="ghcr.io/ohminssup/jwc-platform/sms-relay:${1:-latest}"
remote=/opt/sms-relay
required_keys=(SMS_RELAY_SECRET SOLAPI_API_KEY SOLAPI_API_SECRET SOLAPI_SENDER)

fail() {
	echo "deploy.sh: $1" >&2
	exit 1
}

[[ -f $secrets ]] || fail "$secrets 이 없습니다 (.env.example을 복사해 채우세요)"
mode=$(stat -f %Lp "$secrets" 2>/dev/null || stat -c %a "$secrets")
[[ $mode == 600 ]] || fail "$secrets 권한이 $mode 입니다 (chmod 600)"
for key in "${required_keys[@]}"; do
	grep -q "^${key}=." "$secrets" || fail "$key 값이 비어 있습니다"
done

target=$(terraform -chdir="$here" output -raw ssh_target)
token=$(terraform -chdir="$here" output -raw tunnel_token)
instance=$(terraform -chdir="$here" output -raw instance_name)
region=$(terraform -chdir="$here" output -raw aws_region)
profile=$(terraform -chdir="$here" output -raw aws_profile)

known_hosts=$(mktemp)
trap 'rm -f "$known_hosts"' EXIT
aws ${profile:+--profile "$profile"} lightsail get-instance-access-details \
	--region "$region" --instance-name "$instance" --protocol ssh \
	--query 'accessDetails.hostKeys[].[algorithm,publicKey]' --output text |
	awk -v host="${target#*@}" '{ if ($2 == $1) print host, $2, $3; else print host, $1, $2 }' >"$known_hosts"
[[ -s $known_hosts ]] || fail "Lightsail에 호스트 키가 없습니다. 브라우저 SSH로 한 번 접속해야 기록됩니다 (docs/guides/deploy.md 6.4)"
ssh_opts=(-o BatchMode=yes -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$known_hosts")

# 원격 명령의 $remote는 이 컴퓨터에서 펼친다 (고정 경로)
# shellcheck disable=SC2029
on_vm() {
	ssh "${ssh_opts[@]}" "$target" "$@"
}

on_vm "cloud-init status --wait >/dev/null"
on_vm "umask 077 && cat > $remote/relay.env" <"$secrets"
printf 'TUNNEL_TOKEN=%s\n' "$token" | on_vm "umask 077 && cat > $remote/tunnel.env"
printf 'RELAY_IMAGE=%s\n' "$image" | on_vm "cat > $remote/.env"
on_vm "cat > $remote/compose.yaml" <"$here/compose.yaml"
on_vm "cd $remote && docker compose pull --quiet && docker compose up -d --remove-orphans --wait --wait-timeout 90"

echo "배포 끝: $image → $target"
