/**
 * 클라이언트 분석 이벤트 카탈로그 (데이터). 이벤트마다 보낼 수 있는 속성을 선언한다.
 * 답변 값, 이름, 전화번호, 열람 토큰은 속성으로 두지 않는다. 폼은 slug(공개 주소)로만 식별한다.
 */
import type { EventCatalog, FlagCatalog } from "@jwc/analytics/catalog";

export const CLIENT_EVENTS = {
	/** 홈 화면에서 접수 중인 신청서 클릭 */
	home_form_clicked: ["formSlug"],
	/** 공개 폼 첫 화면 진입 */
	form_viewed: ["formSlug", "mode", "isEditing"],
	/** 폼 단계 이동 (step: 페이지 순서 1부터, 확인 단계는 "review") */
	form_step_viewed: ["formSlug", "step", "stepCount", "mode"],
	/** 채팅형 신청서 문항 응답 또는 건너뜀 (답변 원문은 전송하지 않는다) */
	chat_question_answered: [
		"formSlug",
		"fieldId",
		"fieldType",
		"stepIndex",
		"totalSteps",
		"skipped",
	],
	/** 채팅형 신청서 기존 답변 수정 시작 */
	chat_answer_edited: ["formSlug", "fieldId"],
	/** 채팅형 신청서 최종 확인 단계 도달 */
	chat_review_reached: ["formSlug", "answeredCount", "skippedCount"],
	/** 작성 중 초안 초기화 */
	form_draft_reset: ["formSlug", "mode"],
	/** 신청서 제출 성공 */
	form_submit_succeeded: [
		"formSlug",
		"isNew",
		"mode",
		"durationMs",
		"answerCount",
	],
	/** code는 서버 오류 카탈로그 코드 또는 "network" */
	form_submit_failed: ["formSlug", "code", "mode", "durationMs"],
	/** 신청 내역 확인 화면 */
	submission_viewed: ["formSlug", "paymentState"],
	/** 다른 기기 신청 내역 찾기 팝업 열기 */
	lookup_opened: ["source"],
	/** 신청 내역 찾기 SMS 인증번호 요청 */
	lookup_code_requested: ["ok", "code"],
	/** 신청 내역 찾기 SMS 인증번호 검증 */
	lookup_verified: ["ok", "matchedCount", "autoFilled", "code"],
	/** 기기 웹푸시 알림 설정 팝업 열기 */
	push_dialog_opened: ["visualState"],
	/** 기기 웹푸시 구독/해제 결과 */
	push_subscription_changed: ["action", "ok", "capability"],
	/** 초기 페이지 로드 내비게이션 타이밍 (TTFB·DCL·Load·전송 크기) */
	web_navigation_timing: [
		"route",
		"ttfbMs",
		"domContentLoadedMs",
		"loadMs",
		"transferBytes",
		"navigationType",
	],
	/** SPA 라우트 전환 소요 시간 */
	web_route_transition: ["fromRoute", "toRoute", "durationMs"],
} as const satisfies EventCatalog;

/**
 * 기능 플래그 카탈로그. PostHog에서 켜고 끄며, PostHog를 쓸 수 없을 때는 default를 쓴다.
 */
export const FEATURE_FLAGS = {
	/** 공개 홈·폼 화면의 세션 리플레이 (모든 입력 + 답변 영역 ph-mask 가림). PostHog 플래그로 원격 중지 가능 */
	"session-replay": { default: true },
} as const satisfies FlagCatalog;

/** 안전한 공개 경로(홈·공개 신청서)에서만 세션 리플레이를 허용한다 (관리자·신청 내역·완료 화면 제외) */
const REPLAY_HOME = /^\/$/u;
const REPLAY_FORM = /^\/f\/[^/]+\/?$/u;

export function replayAllowedOn(pathname: string): boolean {
	return REPLAY_HOME.test(pathname) || REPLAY_FORM.test(pathname);
}

/** 신청 내역 주소(/r/<id>)의 id는 열람 권한 역할을 하므로 분석 도구로 보내지 않는다 */
const SUBMISSION_PATH = /\/r\/[^/?#]+/gu;
const AUTH_QUERY = /(?<path>(?:\/admin|\/api\/auth)(?:\/[^?#]*)?)[?#].*$/u;
const COMPLETION_QUERY = /(?<path>\/f\/[^/?#]+\/done\/?)[?#].*$/u;
const ADMIN_FORM_PATH = /^\/admin\/forms\/[^/]+(?<rest>\/.*)?$/u;

export function sanitizeUrl(url: string): string {
	return url
		.replaceAll(SUBMISSION_PATH, "/r/:id")
		.replace(COMPLETION_QUERY, "$<path>")
		.replace(AUTH_QUERY, "$<path>");
}

/** 성능 지표용 라우트 정규화 (열람 토큰·폼 ID·쿼리 제거) */
export function sanitizeRoute(pathname: string): string {
	const cleaned = pathname.split(/[?#]/u)[0] ?? "/";
	if (/^\/r\/[^/]+(?:\/.*)?$/u.test(cleaned)) {
		return "/r/:id";
	}
	if (/^\/f\/[^/]+\/done\/?$/u.test(cleaned)) {
		return "/f/:slug/done";
	}
	if (/^\/f\/[^/]+\/?$/u.test(cleaned)) {
		return "/f/:slug";
	}
	if (ADMIN_FORM_PATH.test(cleaned)) {
		return cleaned.replace(ADMIN_FORM_PATH, "/admin/forms/:id$<rest>");
	}
	return cleaned;
}
