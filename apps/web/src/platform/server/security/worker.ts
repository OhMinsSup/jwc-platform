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
 * 요청 정책과 보안 헤더는 배포 설정에서만 나오므로 첫 요청에서 한 번 만든다.
 * (secureFetch는 모듈 초기화 때 감싸므로 env를 그때 읽지 않는다)
 */

interface SiteSecurity {
	policy: ReturnType<typeof requestPolicy>;
	privateHeaders: Readonly<Record<string, string>>;
	publicHeaders: Readonly<Record<string, string>>;
}

let site: SiteSecurity | null = null;

function buildSiteSecurity(): SiteSecurity {
	const csp = buildCsp(
		cspDirectives({
			dev: import.meta.env.DEV,
			posthogHost: posthogConfig()?.host ?? null,
			turnstile: turnstileConfig() !== null,
		}),
	);
	const publicHeaders = Object.freeze(securityHeaders(csp));
	const privateHeaders = Object.freeze({
		...publicHeaders,
		...privacyHeaders("/admin", [/^\/admin/u]),
	});
	return { policy: requestPolicy(siteOrigin()), publicHeaders, privateHeaders };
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

function responseHeaders(
	security: SiteSecurity,
	pathname: string,
): Readonly<Record<string, string>> {
	return PRIVATE_PATHS.some((pattern) => pattern.test(pathname))
		? security.privateHeaders
		: security.publicHeaders;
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
		site ??= buildSiteSecurity();
		const security = site;
		const { policy } = security;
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
		return withHeaders(response, responseHeaders(security, pathname));
	};
}
