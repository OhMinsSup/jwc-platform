import type { SolapiCredentials } from "@jwc/solapi/client";
import { z } from "zod";

/** 컨테이너 환경 변수 (원본: 배포 담당자 컴퓨터의 config/env/production/sms-relay/.env) */
const EnvSchema = z.object({
	SOLAPI_API_KEY: z.string().min(1),
	SOLAPI_API_SECRET: z.string().min(1),
	SOLAPI_SENDER: z.string().regex(/^\d{8,11}$/u),
	SMS_RELAY_SECRET: z.string().min(32),
	PORT: z.coerce.number().int().min(1).max(65_535).default(8787),
	DATABASE_PATH: z.string().min(1).default("/data/relay.sqlite"),
});

export interface RelayConfig {
	databasePath: string;
	port: number;
	relaySecret: string;
	sender: string;
	solapi: SolapiCredentials;
}

/** 틀린 설정은 이름만 알려 준다 (값은 비밀일 수 있어 오류에 넣지 않는다) */
export function readConfig(
	env: Record<string, string | undefined>,
): RelayConfig {
	const parsed = EnvSchema.safeParse(env);
	if (!parsed.success) {
		const names = [
			...new Set(parsed.error.issues.map((i) => String(i.path[0]))),
		];
		throw new Error(`설정을 확인하세요: ${names.join(", ")}`);
	}
	const value = parsed.data;
	return {
		solapi: {
			apiKey: value.SOLAPI_API_KEY,
			apiSecret: value.SOLAPI_API_SECRET,
		},
		sender: value.SOLAPI_SENDER,
		relaySecret: value.SMS_RELAY_SECRET,
		port: value.PORT,
		databasePath: value.DATABASE_PATH,
	};
}
