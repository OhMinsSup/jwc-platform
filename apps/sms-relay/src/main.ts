import { serve } from "@hono/node-server";
import { importHmacKey } from "@jwc/common/crypto";
import { createSolapiClient } from "@jwc/solapi/client";

import { createApp } from "./app";
import { readConfig } from "./config";
import { openIdempotencyStore } from "./idempotency";
import { createRelay } from "./relay";

/** 컨테이너 진입점: 설정 읽기 → 부품 연결 → HTTP 서버 시작 */
const config = readConfig(process.env);
const relay = createRelay({
	solapi: createSolapiClient(config.solapi),
	sender: config.sender,
	store: openIdempotencyStore(config.databasePath),
	now: Date.now,
	log: (entry) => console.log(JSON.stringify(entry)),
});
const app = createApp({
	relay,
	key: await importHmacKey(config.relaySecret),
	now: Date.now,
});

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
	console.log(JSON.stringify({ event: "sms.relay.started", port: info.port }));
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
	process.on(signal, () => {
		server.close(() => process.exit(0));
	});
}
