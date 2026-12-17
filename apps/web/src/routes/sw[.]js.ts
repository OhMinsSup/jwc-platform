import { createFileRoute } from "@tanstack/react-router";

export const SERVICE_WORKER_SCRIPT = `// Formpass 웹푸시 Service Worker
self.addEventListener("install", () => {
	self.skipWaiting();
});

self.addEventListener("activate", (event) => {
	event.waitUntil(self.clients.claim());
});

const safeSameOriginPath = (url) => {
	if (
		typeof url !== "string" ||
		!url.startsWith("/") ||
		url.startsWith("//") ||
		url.includes("\\\\")
	) {
		return "/";
	}
	try {
		const parsed = new URL(url, self.location.origin);
		if (parsed.origin !== self.location.origin) {
			return "/";
		}
		return parsed.pathname + parsed.search + parsed.hash;
	} catch {
		return "/";
	}
};

self.addEventListener("push", (event) => {
	let payload = {};
	try {
		payload = event.data ? event.data.json() : {};
	} catch {
		payload = { body: event.data ? event.data.text() : "" };
	}
	const title =
		typeof payload.title === "string" && payload.title.trim() !== ""
			? payload.title
			: "Formpass";
	const body = typeof payload.body === "string" ? payload.body : "";
	const url = safeSameOriginPath(payload.url);
	event.waitUntil(
		self.registration.showNotification(title, {
			badge: "/icon-192.png",
			body,
			data: { url },
			icon: "/icon-192.png",
		}),
	);
});

self.addEventListener("notificationclick", (event) => {
	event.notification.close();
	const targetPath = safeSameOriginPath(event.notification.data?.url);
	const targetUrl = new URL(targetPath, self.location.origin).href;
	event.waitUntil(
		self.clients
			.matchAll({ includeUncontrolled: true, type: "window" })
			.then((windowClients) => {
				for (const client of windowClients) {
					if (client.url === targetUrl && "focus" in client) {
						return client.focus();
					}
				}
				return self.clients.openWindow(targetUrl);
			}),
	);
});
`;

/** 웹푸시 Service Worker 스크립트. 갱신이 즉시 반영되도록 no-cache로 내려준다 */
export const Route = createFileRoute("/sw.js")({
	server: {
		handlers: {
			GET: () =>
				new Response(SERVICE_WORKER_SCRIPT, {
					headers: {
						"cache-control": "no-cache",
						"content-type": "application/javascript; charset=utf-8",
						"service-worker-allowed": "/",
					},
				}),
		},
	},
});
