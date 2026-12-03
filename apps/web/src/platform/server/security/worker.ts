import {
	buildCsp,
	privacyHeaders,
	securityHeaders,
	withHeaders,
} from "@jwc/security/headers";
import { clientIpOf, RateLimitExceededError } from "@jwc/security/rate-limit";
import {
	limitRequestBody,
	PayloadTooLargeError,
} from "@jwc/security/request-body";
import { isGuardedMutation, judgeRequest } from "@jwc/security/request-policy";

import { ERROR_CATALOG } from "../errors/catalog";
import { posthogConfig, siteOrigin, turnstileConfig } from "../runtime";
import type { WorkerFetch } from "../telemetry/worker";
import { cspDirectives, PRIVATE_PATHS, requestPolicy } from "./policy";
import { enforceRateLimit } from "./rate-limit";

const PAYLOAD_TOO_LARGE = 413;

/**
 * 워커 fetch 앞단 보안: 정책 표(policy.ts)로 요청을 판정하고, 모든 응답에 보안 헤더를 붙인다.
 * isolate 수명 동안 바뀌지 않는 기본 보안 헤더와 요청 정책은 설정 키로 캐시해 매 요청 재계산을 피한다.
 */

type AppRequestPolicy = ReturnType<typeof requestPolicy>;

let cachedHeaders: { key: string; headers: Record<string, string> } | null =
	null;
let cachedPolicy: { origin: string; policy: AppRequestPolicy } | null = null;

function currentPolicy(): AppRequestPolicy {
	const origin = siteOrigin();
	if (cachedPolicy?.origin === origin) {
		return cachedPolicy.policy;
	}
	const policy = requestPolicy(origin);
	cachedPolicy = { origin, policy };
	return policy;
}

function baseSecurityHeaders(): Record<string, string> {
	const dev = import.meta.env.DEV;
	const posthogHost = posthogConfig()?.host ?? null;
	const turnstile = turnstileConfig() !== null;
	const key = `${String(dev)}:${posthogHost ?? ""}:${String(turnstile)}`;
	if (cachedHeaders?.key === key) {
		return cachedHeaders.headers;
	}
	const csp = buildCsp(cspDirectives({ dev, posthogHost, turnstile }));
	const headers = securityHeaders(csp);
	cachedHeaders = { key, headers };
	return headers;
}

function jsonError(status: number, message: string): Response {
	return Response.json({ ok: false, message }, { status });
}

async function judge(
	request: Request,
	policy: AppRequestPolicy,
): Promise<Response | null> {
	const verdict = judgeRequest(request, policy);
	if (verdict.kind === "reject") {
		return jsonError(verdict.status, verdict.message);
	}
	if (verdict.kind === "rate_limit") {
		try {
			await enforceRateLimit(
				verdict.rule,
				clientIpOf(request.headers),
				Date.now(),
			);
		} catch (error) {
			if (error instanceof RateLimitExceededError) {
				const spec = ERROR_CATALOG.rate_limited;
				return jsonError(spec.status, spec.defaultMessage);
			}
			throw error;
		}
	}
	return null;
}

function responseHeaders(pathname: string): Record<string, string> {
	return {
		...baseSecurityHeaders(),
		...privacyHeaders(pathname, PRIVATE_PATHS),
	};
}

async function dispatch(
	inner: WorkerFetch,
	request: Request,
	env: Parameters<WorkerFetch>[1],
	ctx: Parameters<WorkerFetch>[2],
	policy: AppRequestPolicy,
): Promise<Response> {
	try {
		const bounded = isGuardedMutation(request, policy)
			? await limitRequestBody(request, policy.maxBodyBytes)
			: request;
		return await inner(bounded, env, ctx);
	} catch (error) {
		if (error instanceof PayloadTooLargeError) {
			return jsonError(PAYLOAD_TOO_LARGE, error.message);
		}
		throw error;
	}
}

export function secureFetch(inner: WorkerFetch): WorkerFetch {
	return async (request, env, ctx) => {
		const policy = currentPolicy();
		const rejected = await judge(request, policy);
		const response =
			rejected ?? (await dispatch(inner, request, env, ctx, policy));
		return withHeaders(
			response,
			responseHeaders(new URL(request.url).pathname),
		);
	};
}
