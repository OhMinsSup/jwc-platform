variable "aws_region" {
  description = "Lightsail 리전. Solapi가 국내 IP만 받으므로 서울을 쓴다"
  type        = string
  default     = "ap-northeast-2"
}

variable "aws_profile" {
  description = "AWS CLI 프로필 이름. 비우면 AWS_PROFILE 등 표준 방식으로 자격 증명을 찾는다"
  type        = string
  default     = null
}

variable "availability_zone" {
  type    = string
  default = "ap-northeast-2a"
}

variable "bundle_id" {
  description = "IPv4가 포함된 가장 작은 요금제. 목록: aws lightsail get-bundles --region ap-northeast-2"
  type        = string
  default     = "nano_3_0"
}

variable "blueprint_id" {
  description = "운영체제 이미지. 목록: aws lightsail get-blueprints --region ap-northeast-2"
  type        = string
  default     = "ubuntu_24_04"
}

variable "name" {
  description = "Lightsail 리소스와 Tunnel 이름"
  type        = string
  default     = "jwc-sms-relay"
}

variable "ssh_public_key" {
  description = "배포 담당자의 SSH 공개 키 (한 줄)"
  type        = string
}

variable "ssh_allowed_cidrs" {
  description = "SSH(22)를 허용할 IPv4 CIDR 목록. 0.0.0.0/0은 받지 않는다"
  type        = list(string)

  validation {
    condition = length(var.ssh_allowed_cidrs) > 0 && alltrue([
      for cidr in var.ssh_allowed_cidrs : can(cidrnetmask(cidr)) && cidr != "0.0.0.0/0"
    ])
    error_message = "ssh_allowed_cidrs에는 0.0.0.0/0이 아닌 IPv4 CIDR을 하나 이상 넣어야 합니다."
  }
}

variable "allow_lightsail_browser_ssh" {
  description = "새 인스턴스의 호스트 키를 기록하려고 Lightsail 브라우저 SSH를 잠깐 열 때만 true로 apply한다"
  type        = bool
  default     = false
}

variable "cloudflare_account_id" {
  type = string
}

variable "cloudflare_zone_id" {
  description = "relay_hostname이 속한 Cloudflare 영역(zone) id"
  type        = string
}

variable "relay_hostname" {
  description = "Worker가 부를 중계 서버 주소의 호스트 이름 (예: sms-relay.example.com)"
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$", var.relay_hostname))
    error_message = "relay_hostname은 소문자 호스트 이름이어야 합니다 (https:// 없이)."
  }
}
