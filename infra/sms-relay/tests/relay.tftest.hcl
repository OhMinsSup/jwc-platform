mock_provider "aws" {}

mock_provider "cloudflare" {
  mock_resource "cloudflare_zero_trust_tunnel_cloudflared" {
    defaults = {
      id = "00000000-0000-0000-0000-000000000000"
    }
  }
}

variables {
  aws_profile           = null
  ssh_public_key        = "ssh-ed25519 AAAATEST test"
  ssh_allowed_cidrs     = ["203.0.113.10/32"]
  cloudflare_account_id = "account"
  cloudflare_zone_id    = "zone"
  relay_hostname        = "sms-relay.example.com"
}

run "relay_uses_ipv4_and_opens_only_ssh" {
  command = plan

  assert {
    condition     = aws_lightsail_instance.relay.ip_address_type == "ipv4"
    error_message = "Solapi 허용 IP를 벗어나지 않도록 IPv4만 써야 합니다"
  }

  assert {
    condition = length(aws_lightsail_instance_public_ports.relay.port_info) == 1 && alltrue([
      for port in aws_lightsail_instance_public_ports.relay.port_info :
      port.from_port == 22 && port.to_port == 22 && length(port.ipv6_cidrs) == 0
    ])
    error_message = "들어오는 포트는 SSH(22) 하나뿐이어야 합니다"
  }

  assert {
    condition = alltrue([
      for port in aws_lightsail_instance_public_ports.relay.port_info : length(port.cidr_list_aliases) == 0
    ])
    error_message = "Lightsail 브라우저 SSH는 기본으로 닫혀 있어야 합니다"
  }

  assert {
    condition     = output.relay_url == "https://sms-relay.example.com"
    error_message = "Worker에 넣을 주소는 https여야 합니다"
  }
}

run "cloud_init_runs_under_posix_sh" {
  command = plan

  assert {
    condition = (
      startswith(aws_lightsail_instance.relay.user_data, "#!/bin/sh\n") &&
      !strcontains(aws_lightsail_instance.relay.user_data, "pipefail")
    )
    error_message = "Lightsail은 user_data를 /bin/sh(dash)로 실행하므로 bash 전용 문법(pipefail 등)을 쓰면 안 됩니다"
  }
}

run "dns_points_to_tunnel" {
  command = apply

  assert {
    condition     = cloudflare_dns_record.relay.type == "CNAME" && cloudflare_dns_record.relay.proxied
    error_message = "중계 주소는 프록시된 CNAME이어야 합니다"
  }

  assert {
    condition     = cloudflare_dns_record.relay.content == "00000000-0000-0000-0000-000000000000.cfargotunnel.com"
    error_message = "DNS는 Tunnel 주소를 가리켜야 합니다"
  }

  assert {
    condition = (
      cloudflare_zero_trust_tunnel_cloudflared_config.relay.config.ingress[0].service == "http://relay:8787" &&
      cloudflare_zero_trust_tunnel_cloudflared_config.relay.config.ingress[1].service == "http_status:404"
    )
    error_message = "Tunnel은 중계 서버 컨테이너로만 보내고 나머지는 404여야 합니다"
  }
}

run "rejects_open_ssh" {
  command = plan

  variables {
    ssh_allowed_cidrs = ["0.0.0.0/0"]
  }

  expect_failures = [var.ssh_allowed_cidrs]
}

run "rejects_url_as_hostname" {
  command = plan

  variables {
    relay_hostname = "https://sms-relay.example.com"
  }

  expect_failures = [var.relay_hostname]
}
