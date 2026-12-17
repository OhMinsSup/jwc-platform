#!/usr/bin/env bash
# 이 폴더에서 terraform을 실행한다. 저장소 루트의 pnpm sms-relay:* 스크립트가 부른다.
#   infra/sms-relay/terraform.sh <terraform 인자...>
# CLOUDFLARE_API_TOKEN이 비어 있으면 토큰 파일(기본 ~/.config/jwc/cloudflare-api-token, 권한 600)에서 읽는다.
# 토큰은 화면에 출력하지 않는다.
set -euo pipefail

here=$(cd "$(dirname "$0")" && pwd)
token_file="${CLOUDFLARE_API_TOKEN_FILE:-$HOME/.config/jwc/cloudflare-api-token}"

fail() {
	echo "terraform.sh: $1" >&2
	exit 1
}

if [[ -z ${CLOUDFLARE_API_TOKEN:-} && -f $token_file ]]; then
	mode=$(stat -f %Lp "$token_file" 2>/dev/null || stat -c %a "$token_file")
	[[ $mode == 600 ]] || fail "$token_file 권한이 $mode 입니다 (chmod 600)"
	CLOUDFLARE_API_TOKEN=$(<"$token_file")
	export CLOUDFLARE_API_TOKEN
fi

exec terraform -chdir="$here" "$@"
