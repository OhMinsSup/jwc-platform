import { serve } from "@hono/node-server";
import { importHmacKey } from "@jwc/common/crypto";
import { createSolapiClient } from "@jwc/solapi/client";

import { createApp } from "./http/app";
import { readConfig } from "./platform/config";
import { createShutdown } from "./platform/lifecycle";
import { createJsonLogger } from "./platform/log";
import { openIdempotencyStore } from "./server/idempotency";
import { createRelay } from "./server/relay";

/**
 * 조립 지점 (composition root): 환경 변수를 읽고 부품을 연결하는 유일한 곳.
 * 판단은 domain/, 유스케이스·어댑터는 server/, HTTP는 http/, 운영 기반은 platform/에 있다.
 */
const config = readConfig(process.env);
const log = createJsonLogger();
const store = openIdempotencyStore(config.databasePath);
const relay = createRelay({
	solapi: createSolapiClient(config.solapi),
	sender: config.sender,
	store,
	now: Date.now,
	log,
});
const app = createApp({
	relay,
	key: await importHmacKey(config.relaySecret),
	now: Date.now,
	log,
	ready: store.ping,
});

const server = serve({ fetch: app.fetch, port: config.port }, (info) => {
	log("relay.started", { port: info.port });
});

const shutdown = createShutdown({
	// 새 연결을 막고 진행 중인 요청이 끝나면 풀린다 (쉬는 keep-alive 연결은 바로 닫힌다)
	closeServer: () => server[Symbol.asyncDispose](),
	closeStore: store.close,
	exit: (code) => process.exit(code),
	log,
});

for (const signal of ["SIGINT", "SIGTERM"] as const) {
	process.on(signal, () => {
		shutdown(signal).catch(() => process.exit(1));
	});
}

process.on("uncaughtException", (error) => {
	log("relay.error", { errorName: error.name });
	process.exit(1);
});
