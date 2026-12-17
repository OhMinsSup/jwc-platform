output "static_ip" {
  description = "Solapi API 키의 허용 IP에 등록할 주소"
  value       = aws_lightsail_static_ip.relay.ip_address
}

output "relay_url" {
  description = "Worker의 SMS_RELAY_URL 값"
  value       = "https://${var.relay_hostname}"
}

output "instance_name" {
  description = "deploy.sh가 AWS API에서 SSH 호스트 키를 받을 때 쓴다"
  value       = aws_lightsail_instance.relay.name
}

output "aws_region" {
  value = var.aws_region
}

output "aws_profile" {
  description = "deploy.sh가 aws CLI에 넘길 프로필 (비어 있으면 표준 방식)"
  value       = var.aws_profile == null ? "" : var.aws_profile
}

output "ssh_target" {
  value = "${aws_lightsail_instance.relay.username}@${aws_lightsail_static_ip.relay.ip_address}"
}

output "tunnel_token" {
  description = "cloudflared 실행 토큰. deploy.sh가 읽어 VM에 올린다"
  value       = data.cloudflare_zero_trust_tunnel_cloudflared_token.relay.token
  sensitive   = true
}
