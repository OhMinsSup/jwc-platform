/** 주소의 열람 토큰·폼 ID·서버 함수 해시를 자리 이름으로 바꾸는 규칙. 처음 맞는 줄 하나만 쓴다 */
const ROUTE_RULES: readonly (readonly [RegExp, string])[] = [
	[/^\/r\/[^/]+(?:\/.*)?$/u, "/r/:id"],
	[/^\/f\/[^/]+\/done\/?$/u, "/f/:slug/done"],
	[/^\/f\/[^/]+\/?$/u, "/f/:slug"],
	[/^\/admin\/forms\/[^/]+(?<rest>\/.*)?$/u, "/admin/forms/:id$<rest>"],
	[/^\/_serverFn\/[^/]+(?:\/.*)?$/u, "/_serverFn/:fn"],
];

/** 로그·성능 지표에 남길 수 있는 경로 (예: `/r/abc?ref=sms` → `/r/:id`) */
export function routePattern(path: string): string {
	const pathname = path.split(/[?#]/u)[0] ?? "/";
	for (const [pattern, replacement] of ROUTE_RULES) {
		if (pattern.test(pathname)) {
			return pathname.replace(pattern, replacement);
		}
	}
	return pathname;
}
