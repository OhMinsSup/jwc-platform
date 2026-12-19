import { buildCsp, createHeaderPolicy } from "@jwc/security/headers";
import type { HeaderPolicy } from "@jwc/security/headers";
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
	headers: HeaderPolicy;
	policy: ReturnType<typeof requestPolicy>;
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
	return {
		policy: requestPolicy(siteOrigin()),
		headers: createHeaderPolicy(csp, PRIVATE_PATHS),
	};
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

const PUBLIC_HTML_CACHE_CONTROL =
	"public, max-age=0, s-maxage=15, stale-while-revalidate=60";

function isCacheablePublicHtml(
	request: Request,
	response: Response,
	pathname: string,
): boolean {
	if (request.method !== "GET" || response.status !== 200) {
		return false;
	}
	if (
		response.headers.has("cache-control") ||
		response.headers.has("set-cookie")
	) {
		return false;
	}
	const contentType = response.headers.get("content-type") ?? "";
	if (!contentType.includes("text/html")) {
		return false;
	}
	return (
		pathname === "/" ||
		(/^\/f\/[^/]+\/?$/u.test(pathname) &&
			!PRIVATE_PATHS.some((pattern) => pattern.test(pathname)))
	);
}

export function secureFetch(inner: WorkerFetch): WorkerFetch {
	return async (request, env, ctx) => {
		site ??= buildSiteSecurity();
		const { headers, policy } = site;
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
		const secured = headers.apply(response, pathname);
		if (isCacheablePublicHtml(request, secured, pathname)) {
			secured.headers.set("cache-control", PUBLIC_HTML_CACHE_CONTROL);
		}
		return secured;
	};
}
