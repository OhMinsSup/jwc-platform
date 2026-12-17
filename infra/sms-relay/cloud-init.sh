#!/bin/sh
# Lightsail 첫 부팅 때 한 번 실행된다. 비밀값은 여기에 두지 않는다 (deploy.sh가 SSH로 올린다).
# Lightsail은 이 내용을 자기 초기화 스크립트 뒤에 붙여 /bin/sh(dash)로 실행하므로 POSIX sh 문법만 쓴다.
set -eu
export DEBIAN_FRONTEND=noninteractive

if [ ! -f /swapfile ]; then
	fallocate -l 1G /swapfile
	chmod 600 /swapfile
	mkswap /swapfile
	swapon /swapfile
	echo "/swapfile none swap sw 0 0" >>/etc/fstab
fi

apt-get update
apt-get install -y --no-install-recommends docker.io docker-compose-v2 unattended-upgrades

cat >/etc/apt/apt.conf.d/20auto-upgrades <<'CONF'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
CONF

systemctl enable --now docker
usermod -aG docker ubuntu
install -d -m 750 -o ubuntu -g ubuntu /opt/sms-relay
