import { createServerFn } from "@tanstack/react-start";

import {
	posthogConfig,
	siteOrigin,
	turnstileConfig,
	webPushConfig,
} from "../server/runtime";

/**
 * 브라우저에 넘기는 공개 설정. PostHog 프로젝트 키(phc_)와 VAPID 공개 키는 원래 공개 키다.
 * 비밀값은 여기에 넣지 않는다.
 */
export const getClientConfigFn = createServerFn({ method: "GET" }).handler(
	() => {
		const posthog = posthogConfig();
		return {
			analytics: posthog ? { key: posthog.apiKey, host: posthog.host } : null,
			/** 공개 사이트 출처(SITE_URL). 공유 미리보기 이미지의 절대 주소에 쓴다 */
			siteOrigin: siteOrigin(),
			/** Turnstile 사이트 키(공개). 없으면 위젯을 그리지 않는다 */
			turnstileSiteKey: turnstileConfig()?.siteKey ?? null,
			/** 웹푸시 VAPID 공개 키. 없으면 신청자 알림 토글을 숨긴다 */
			vapidPublicKey: webPushConfig()?.publicKey ?? null,
		};
	},
);
