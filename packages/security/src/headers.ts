/**
 * 보안 응답 헤더. CSP 지시어와 비공개 경로는 앱이 데이터로 넘기고,
 * 여기서는 공개/비공개 헤더 표를 한 번만 만들어 응답에 붙인다.
 */

export type CspDirectives = Readonly<Record<string, readonly string[]>>;

export interface HeaderPolicy {
	/** 경로가 비공개인지 판정해 알맞은 보안 헤더를 붙인 새 응답을 돌려준다 */
	apply: (response: Response, pathname: string) => Response;
	/** 경로에 적용할 헤더 표 (공개 또는 비공개) */
	headersFor: (pathname: string) => Readonly<Record<string, string>>;
}

/** 빈 값 목록은 'none'으로 바꾼다 (지시어를 빠뜨려 default-src로 넓어지는 실수 방지) */
export function buildCsp(directives: CspDirectives): string {
	return Object.entries(directives)
		.map(
			([name, values]) =>
				`${name} ${values.length > 0 ? values.join(" ") : "'none'"}`,
		)
		.join("; ");
}

const PRIVATE_HEADERS: Readonly<Record<string, string>> = Object.freeze({
	"cache-control": "no-store",
	"x-robots-tag": "noindex, nofollow",
	"referrer-policy": "no-referrer",
});

function baseSecurityHeaders(csp: string): Readonly<Record<string, string>> {
	return Object.freeze({
		"content-security-policy": csp,
		"strict-transport-security": "max-age=31536000; includeSubDomains",
		"x-content-type-options": "nosniff",
		"x-frame-options": "DENY",
		// 다른 출처로는 출처만 보낸다 (주소의 비밀 경로 조각이 외부로 새지 않게)
		"referrer-policy": "strict-origin-when-cross-origin",
		"permissions-policy":
			"camera=(), microphone=(), geolocation=(), payment=()",
		"cross-origin-opener-policy": "same-origin",
	});
}

function applyHeaders(
	response: Response,
	extra: Readonly<Record<string, string>>,
): Response {
	const headers = new Headers(response.headers);
	for (const [name, value] of Object.entries(extra)) {
		headers.set(name, value);
	}
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers,
	});
}

/** 공개/비공개 보안 헤더 표를 미리 얼려 두고 경로별로 적용한다 */
export function createHeaderPolicy(
	csp: string,
	privatePaths: readonly RegExp[],
): HeaderPolicy {
	const publicHeaders = baseSecurityHeaders(csp);
	const privateHeaders = Object.freeze({
		...publicHeaders,
		...PRIVATE_HEADERS,
	});
	const headersFor = (pathname: string) =>
		privatePaths.some((pattern) => pattern.test(pathname))
			? privateHeaders
			: publicHeaders;
	return {
		headersFor,
		apply: (response, pathname) => applyHeaders(response, headersFor(pathname)),
	};
}
