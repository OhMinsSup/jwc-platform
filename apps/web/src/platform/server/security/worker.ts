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
import { inspectRequest } from "@jwc/security/request-policy";
import type { RequestVerdict } from "@jwc/security/request-policy";

import { ERROR_CATALOG } from "../errors/catalog";
import { posthogConfig, siteOrigin, turnstileConfig } from "../runtime";
import type { WorkerFetch } from "../telemetry/worker";
import { cspDirectives, PRIVATE_PATHS, requestPolicy } from "./policy";
import type { RateLimitRule } from "./policy";
import { enforceRateLimit } from "./rate-limit";

const PAYLOAD_TOO_LARGE = 413;

/**
 * 워커 fetch 앞단 보안: 정책 표(policy.ts)로 요청을 판정하고, 모든 응답에 보안 헤더를 붙인다.
 * isolate 수명 동안 바뀌지 않는 기본/비공개 보안 헤더와 요청 정책은 설정 키로 캐시해 매 요청 재계산을 피한다.
 */

type AppRequestPolicy = ReturnType<typeof requestPolicy>;

interface CachedHeaderPair {
	key: string;
	privateHeaders: Readonly<Record<string, string>>;
	publicHeaders: Readonly<Record<string, string>>;
}

let cachedHeaders: CachedHeaderPair | null = null;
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

function currentHeaderPair(): CachedHeaderPair {
	const dev = import.meta.env.DEV;
	const posthogHost = posthogConfig()?.host ?? null;
	const turnstile = turnstileConfig() !== null;
	const key = `${String(dev)}:${posthogHost ?? ""}:${String(turnstile)}`;
	if (cachedHeaders?.key === key) {
		return cachedHeaders;
	}
	const csp = buildCsp(cspDirectives({ dev, posthogHost, turnstile }));
	const publicHeaders = Object.freeze(securityHeaders(csp));
	const privateHeaders = Object.freeze({
		...publicHeaders,
		...privacyHeaders("/admin", [/^\/admin/u]),
	});
	cachedHeaders = { key, publicHeaders, privateHeaders };
	return cachedHeaders;
}

function jsonError(status: number, message: string): Response {
	return Response.json({ ok: false, message }, { status });
}

async function applyVerdict(
	request: Request,
	verdict: RequestVerdict<RateLimitRule>,
): Promise<Response | null> {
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

function responseHeaders(pathname: string): Readonly<Record<string, string>> {
	const pair = currentHeaderPair();
	return PRIVATE_PATHS.some((pattern) => pattern.test(pathname))
		? pair.privateHeaders
		: pair.publicHeaders;
}

async function dispatch(
	inner: WorkerFetch,
	request: Request,
	env: Parameters<WorkerFetch>[1],
	ctx: Parameters<WorkerFetch>[2],
	maxBodyBytes: number | null,
): Promise<Response> {
	try {
		const bounded =
			maxBodyBytes === null
				? request
				: await limitRequestBody(request, maxBodyBytes);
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
		const { guarded, pathname, verdict } = inspectRequest(request, policy);
		const rejected = await applyVerdict(request, verdict);
		const response =
			rejected ??
			(await dispatch(
				inner,
				request,
				env,
				ctx,
				guarded ? policy.maxBodyBytes : null,
			));
		return withHeaders(response, responseHeaders(pathname));
	};
}
