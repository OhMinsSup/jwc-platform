resource "aws_lightsail_key_pair" "deploy" {
  name       = "${var.name}-deploy"
  public_key = var.ssh_public_key
}

# IPv4만 쓴다: 듀얼 스택이면 Solapi로 가는 요청이 IPv6로 나가 고정 IP 허용 목록을 벗어날 수 있다
resource "aws_lightsail_instance" "relay" {
  name              = var.name
  availability_zone = var.availability_zone
  blueprint_id      = var.blueprint_id
  bundle_id         = var.bundle_id
  ip_address_type   = "ipv4"
  key_pair_name     = aws_lightsail_key_pair.deploy.name
  user_data         = file("${path.module}/cloud-init.sh")
}

resource "aws_lightsail_static_ip" "relay" {
  name = "${var.name}-ip"
}

resource "aws_lightsail_static_ip_attachment" "relay" {
  static_ip_name = aws_lightsail_static_ip.relay.name
  instance_name  = aws_lightsail_instance.relay.name
}

# 들어오는 포트는 SSH 하나. 요청은 cloudflared가 바깥으로 연 Tunnel로만 들어온다
resource "aws_lightsail_instance_public_ports" "relay" {
  instance_name = aws_lightsail_instance.relay.name

  port_info {
    protocol   = "tcp"
    from_port  = 22
    to_port    = 22
    cidrs      = var.ssh_allowed_cidrs
    ipv6_cidrs = []
  }
}
