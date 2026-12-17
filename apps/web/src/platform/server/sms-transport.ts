import {
	createRelaySender,
	createSolapiSender,
	loggingSender,
} from "@jwc/sms/sender";
import type { SmsSender } from "@jwc/sms/sender";

type SmsTransport = "relay" | "solapi";

export interface SmsEnv {
	SMS_MODE: "live" | "log";
	SMS_RELAY_SECRET?: string;
	SMS_RELAY_URL?: string;
	SMS_TRANSPORT: SmsTransport;
	SOLAPI_API_KEY?: string;
	SOLAPI_API_SECRET?: string;
	SOLAPI_SENDER?: string;
}

export interface SmsTransportDeps {
	fetch?: typeof fetch;
	requestId?: () => string | undefined;
}

type TransportFactory = (env: SmsEnv, deps: SmsTransportDeps) => SmsSender;

function missing(transport: SmsTransport, names: readonly string[]): Error {
	return new Error(
		`SMS_TRANSPORT=${transport} 에는 ${names.join(" / ")} 가 필요합니다`,
	);
}

const TRANSPORTS: Record<SmsTransport, TransportFactory> = {
	solapi: (env, deps) => {
		const { SOLAPI_API_KEY, SOLAPI_API_SECRET, SOLAPI_SENDER } = env;
		if (!(SOLAPI_API_KEY && SOLAPI_API_SECRET && SOLAPI_SENDER)) {
			throw missing("solapi", [
				"SOLAPI_API_KEY",
				"SOLAPI_API_SECRET",
				"SOLAPI_SENDER",
			]);
		}
		return createSolapiSender(
			{
				apiKey: SOLAPI_API_KEY,
				apiSecret: SOLAPI_API_SECRET,
				sender: SOLAPI_SENDER,
			},
			{ fetch: deps.fetch },
		);
	},
	relay: (env, deps) => {
		const { SMS_RELAY_URL, SMS_RELAY_SECRET } = env;
		if (!(SMS_RELAY_URL && SMS_RELAY_SECRET)) {
			throw missing("relay", ["SMS_RELAY_URL", "SMS_RELAY_SECRET"]);
		}
		if (URL.parse(SMS_RELAY_URL)?.protocol !== "https:") {
			throw new Error("SMS_RELAY_URL 은 https 주소여야 합니다");
		}
		return createRelaySender(
			{ url: SMS_RELAY_URL, secret: SMS_RELAY_SECRET },
			{ fetch: deps.fetch, requestId: deps.requestId },
		);
	},
};

/** `SMS_MODE=live`일 때만 실제로 보낸다. 보내는 길은 `SMS_TRANSPORT`가 정한다 */
export function selectSmsSender(
	env: SmsEnv,
	deps: SmsTransportDeps = {},
): SmsSender {
	if (env.SMS_MODE !== "live") {
		return loggingSender;
	}
	return TRANSPORTS[env.SMS_TRANSPORT](env, deps);
}
