resource "cloudflare_zero_trust_tunnel_cloudflared" "relay" {
  account_id = var.cloudflare_account_id
  name       = var.name
  config_src = "cloudflare"
}

resource "cloudflare_zero_trust_tunnel_cloudflared_config" "relay" {
  account_id = var.cloudflare_account_id
  tunnel_id  = cloudflare_zero_trust_tunnel_cloudflared.relay.id

  config = {
    ingress = [
      {
        hostname = var.relay_hostname
        service  = "http://relay:8787"
      },
      {
        service = "http_status:404"
      },
    ]
  }
}

resource "cloudflare_dns_record" "relay" {
  zone_id = var.cloudflare_zone_id
  name    = var.relay_hostname
  type    = "CNAME"
  content = "${cloudflare_zero_trust_tunnel_cloudflared.relay.id}.cfargotunnel.com"
  proxied = true
  ttl     = 1
}

data "cloudflare_zero_trust_tunnel_cloudflared_token" "relay" {
  account_id = var.cloudflare_account_id
  tunnel_id  = cloudflare_zero_trust_tunnel_cloudflared.relay.id
}
