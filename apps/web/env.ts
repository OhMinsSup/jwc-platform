import { boolean, defineEnv, email, oneOf, string, url } from "void/env";

/**
 * 환경 변수 스키마 (로컬은 dotenv-cli로 주입 / 운영은 `void secret put`).
 * 비밀값에는 default를 두지 않는다.
 */
export default defineEnv({
	/** 사이트 공개 주소 (Better Auth baseURL, SMS 링크) */
	SITE_URL: url(),

	/** Better Auth 세션 서명 키 (32자 이상 랜덤) */
	BETTER_AUTH_SECRET: string(),
	/** 관리자 가입/접근 허용 이메일 (쉼표 구분) */
	ADMIN_EMAILS: string(),
	/** 관리자별 인증 번호. 이메일=휴대전화번호, 쉼표 구분. */
	ADMIN_PHONES: string().default(""),

	/** 개인정보 암호화/해시용 마스터 키 (base64, 32바이트) — HKDF로 용도별 키 파생 */
	DATA_KEY: string(),

	/** Google 서비스 계정 */
	GOOGLE_SERVICE_ACCOUNT_EMAIL: email(),
	GOOGLE_PRIVATE_KEY: string(),
	/** 응답을 저장할 스프레드시트 (폼마다 탭 1개) */
	GOOGLE_SPREADSHEET_ID: string(),

	/**
	 * 응답 저장소 어댑터. sheets(기본) = Google Sheets 주 DB, memory = 로컬 개발/검증 전용
	 * (워커 isolate 메모리라 재시작하면 사라진다. 운영에서 쓰지 않는다)
	 */
	SUBMISSION_STORE: oneOf(["sheets", "memory"]).default("sheets"),

	/** SMS: live면 실제 발송, log면 로그만 남김 (개발 안전장치) */
	SMS_MODE: oneOf(["live", "log"]).default("log"),
	/** SMS 보내는 길: solapi = Worker가 Solapi 직접 호출, relay = 국내 고정 IP 중계 서버(apps/sms-relay) */
	SMS_TRANSPORT: oneOf(["solapi", "relay"]).default("solapi"),
	SOLAPI_API_KEY: string().optional(),
	SOLAPI_API_SECRET: string().optional(),
	SOLAPI_SENDER: string().optional(),
	/** 중계 서버 주소 (예: https://sms-relay.example.org) */
	SMS_RELAY_URL: string().optional(),
	/** 중계 서버 요청 서명 비밀 (32자 이상, 중계 서버의 SMS_RELAY_SECRET과 같은 값) */
	SMS_RELAY_SECRET: string().optional(),

	/** 웹푸시(VAPID): live면 실제 푸시 발송, log면 로그만 남김 (개발 안전장치) */
	PUSH_MODE: oneOf(["live", "log"]).default("log"),
	/** 웹푸시 공개 키(base64url P-256). 공개·비밀 키가 모두 있어야 웹푸시 UI와 발송이 켜진다 */
	VAPID_PUBLIC_KEY: string().optional(),
	/** 웹푸시 비밀 키(base64url P-256 32바이트). 운영 Secret으로만 주입 */
	VAPID_PRIVATE_KEY: string().optional(),
	/** VAPID 연락처(mailto:… 또는 https://…). 비우면 SITE_URL을 사용한다 */
	VAPID_SUBJECT: string().optional(),

	/** PostHog 프로젝트 키(phc_…, 공개 키). 없으면 분석/오류 추적/리플레이를 보내지 않는다 */
	POSTHOG_KEY: string().optional(),
	/** PostHog 수집 주소 (예: https://us.i.posthog.com, EU는 https://eu.i.posthog.com) */
	POSTHOG_HOST: url().default("https://us.i.posthog.com"),

	/** Cloudflare Turnstile(봇 방지). 둘 다 있으면 공개 제출에 Turnstile 통과가 필요하다 */
	TURNSTILE_SITE_KEY: string().optional(),
	TURNSTILE_SECRET_KEY: string().optional(),

	/** 첫 관리자 부트스트랩 허용 여부: 관리자 계정이 하나도 없을 때만 초대 코드 없이 가입할 수 있다 */
	ADMIN_SIGNUP_ENABLED: boolean().default(true),
});
