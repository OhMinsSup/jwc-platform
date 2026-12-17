# `@jwc/web-push`

Web Crypto 기반 Web Push(RFC 8292 VAPID · RFC 8291/8188 `aes128gcm`) 프로토콜과 발송 어댑터 패키지입니다. Cloudflare Workers와 Node 런타임에서 외부 네이티브 의존성 없이 동작합니다.

## 모듈 구성

| 경로                         | 역할                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `@jwc/web-push/subscription` | 구독 스키마(`WebPushSubscriptionSchema`), 공개 HTTPS 엔드포인트·P-256/auth 키 검증                           |
| `@jwc/web-push/crypto`       | VAPID ES256 키 가져오기·JWT 서명, `aes128gcm` 본문 암호화, HTTP 요청 조립                                    |
| `@jwc/web-push/sender`       | `PushSender` 인터페이스, `PushSendError`, VAPID 키를 인스턴스 수명 동안 재사용하는 HTTP 발송기와 로그 발송기 |
