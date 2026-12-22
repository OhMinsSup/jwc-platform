import { spawn } from "node:child_process";
import { createServer, request } from "node:http";
import { fileURLToPath } from "node:url";
import { createGzip } from "node:zlib";

const WEB_APP_DIR = fileURLToPath(
	new URL("../../../apps/web/", import.meta.url),
);

// Cloudflare는 정적 텍스트 자산을 압축한다. 로컬 preview에는 압축이 없으므로
// 공개 더미 performance 빌드 앞에서만 같은 전송 조건을 재현한다. 제품 서버에는 포함되지 않는다.
const preview = spawn(
	"pnpm",
	[
		"exec",
		"vp",
		"preview",
		"--mode",
		"performance",
		"--port",
		"5182",
		"--strictPort",
	],
	{ cwd: WEB_APP_DIR, stdio: "inherit" },
);
const UPSTREAM_HOST = "localhost";
const UPSTREAM_PORT = 5182;

/** @param {string | undefined} rawUrl - 요청 URL 경로 */
function safeUpstreamPath(rawUrl) {
	if (
		typeof rawUrl !== "string" ||
		!rawUrl.startsWith("/") ||
		rawUrl.startsWith("//")
	) {
		return null;
	}
	const parsed = new URL(rawUrl, `http://${UPSTREAM_HOST}:${UPSTREAM_PORT}`);
	if (
		parsed.protocol !== "http:" ||
		parsed.hostname !== UPSTREAM_HOST ||
		parsed.port !== String(UPSTREAM_PORT) ||
		parsed.pathname.includes("..")
	) {
		return null;
	}
	return `${parsed.pathname}${parsed.search}`;
}

const server = createServer((incoming, outgoing) => {
	const path = safeUpstreamPath(incoming.url ?? "/");
	if (path === null) {
		outgoing.writeHead(400);
		outgoing.end("Invalid request path");
		return;
	}
	const upstream = request(
		{
			hostname: UPSTREAM_HOST,
			port: UPSTREAM_PORT,
			path,
			method: incoming.method,
			headers: {
				...incoming.headers,
				host: `${UPSTREAM_HOST}:${UPSTREAM_PORT}`,
			},
		},
		(response) => {
			const compress =
				incoming.method === "GET" &&
				/^\/assets\/[^?]+\.(?:css|js)(?:\?|$)/u.test(path);
			const headers = { ...response.headers };
			if (compress) {
				delete headers["content-length"];
				headers["content-encoding"] = "gzip";
				headers.vary = "Accept-Encoding";
			}
			outgoing.writeHead(response.statusCode ?? 502, headers);
			if (compress) {
				response.pipe(createGzip()).pipe(outgoing);
			} else {
				response.pipe(outgoing);
			}
		},
	);
	upstream.on("error", () => {
		outgoing.writeHead(503);
		outgoing.end("Performance preview is starting");
	});
	incoming.pipe(upstream);
});
server.listen(5181, "localhost");
preview.on("exit", () => {
	server.close();
});
