import { parseArgs } from "node:util";

import { generateRandomString, hashPassword } from "better-auth/crypto";

import { ADMIN_AUTH_POLICY } from "../src/features/admin-access/domain/admin-auth-policy";
import { parseAdminDirectory } from "../src/features/admin-access/domain/admin-directory";
import { normalizeEmail } from "../src/features/admin-access/domain/admin-signup";

/**
 * 로컬 개발용 관리자 seed (순수 판단 + 자격 증명 준비).
 * I/O(env 읽기, 파일, void CLI)는 seed-dev-admin.ts가 맡는다.
 */

const DEV_ADMIN = {
	id: "dev-admin",
	accountId: "dev-admin-account",
	name: "로컬 개발 관리자",
} as const;

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const GENERATED_PASSWORD_LENGTH = 24;
const END_OF_OPTIONS = "--";

/**
 * `pnpm <script> -- --email ...`은 `--`까지 그대로 넘긴다. parseArgs는 `--` 뒤를
 * 위치 인자로 보므로 맨 앞의 `--` 하나만 떼고 읽는다. 모르는 옵션은 parseArgs가 거절한다.
 */
export function parseSeedArgs(argv: readonly string[]): {
	email: string | undefined;
	password: string | undefined;
} {
	const args = argv[0] === END_OF_OPTIONS ? argv.slice(1) : [...argv];
	const { values } = parseArgs({
		args,
		options: { email: { type: "string" }, password: { type: "string" } },
	});
	return { email: values.email, password: values.password };
}

export interface LocalGuardFacts {
	siteUrl: string;
	nodeEnv: string | undefined;
	/** .void/local-d1.json의 persistRoot. 없으면 기본 개발 D1 */
	persistRoot: string | null;
}

/** 로컬 개발 D1·로컬 주소일 때만 통과한다. 아니면 이유를 담아 던진다 */
export function assertLocalDevelopment(facts: LocalGuardFacts): void {
	if (facts.nodeEnv === "production") {
		throw new Error("NODE_ENV=production에서는 실행할 수 없습니다");
	}
	const { hostname } = new URL(facts.siteUrl);
	if (!LOCAL_HOSTS.has(hostname)) {
		throw new Error(
			`SITE_URL이 로컬 주소가 아닙니다(${hostname}). 로컬 개발 설정에서만 실행합니다`,
		);
	}
	if (facts.persistRoot !== null) {
		throw new Error(
			`E2E/성능 검사용 D1(${facts.persistRoot})이 선택되어 있습니다. 해당 서버를 끄고 .void/local-d1.json을 지운 뒤 다시 실행하세요`,
		);
	}
}

/** 허용 목록(ADMIN_EMAILS/ADMIN_PHONES)에서 seed할 관리자를 고른다. 이메일을 안 주면 첫 번째 */
export function selectRegistration(config: {
	emails: string;
	phones: string;
	email: string | undefined;
}): { email: string; phoneNumber: string } {
	const directory = parseAdminDirectory(config);
	const email = config.email
		? normalizeEmail(config.email)
		: [...directory.keys()][0];
	const registration = email ? directory.get(email) : undefined;
	if (!registration) {
		throw new Error(
			`ADMIN_EMAILS에 없는 이메일입니다: ${email ?? "(비어 있음)"}`,
		);
	}
	if (!registration.phoneNumber) {
		throw new Error(
			`ADMIN_PHONES에 ${registration.email}=휴대전화번호 를 추가해주세요`,
		);
	}
	return { email: registration.email, phoneNumber: registration.phoneNumber };
}

function assertPasswordPolicy(password: string): void {
	const { minLength, maxLength } = ADMIN_AUTH_POLICY.password;
	if (password.length < minLength || password.length > maxLength) {
		throw new Error(`비밀번호는 ${minLength}~${maxLength}자여야 합니다`);
	}
}

export interface DevAdminCredentials {
	password: string;
	stored: {
		passwordHash: string;
	};
}

export async function createDevAdminCredentials(input: {
	password: string | undefined;
}): Promise<DevAdminCredentials> {
	const password =
		input.password ?? generateRandomString(GENERATED_PASSWORD_LENGTH);
	assertPasswordPolicy(password);
	return {
		password,
		stored: {
			passwordHash: await hashPassword(password),
		},
	};
}

/** SQL 문자열 리터럴 (작은따옴표 두 번) */
const sqlText = (value: string) => `'${value.replaceAll("'", "''")}'`;

/**
 * 같은 이메일/고정 id의 계정을 지우고 휴대전화 인증을 마친 상태로 다시 넣는다.
 * 다른 데이터는 건드리지 않는다.
 */
export function devAdminSeedSql(input: {
	email: string;
	phoneNumber: string;
	stored: DevAdminCredentials["stored"];
	now: number;
}): string {
	const { email, phoneNumber, stored, now } = input;
	const userId = sqlText(DEV_ADMIN.id);
	const owners = `SELECT id FROM user WHERE email = ${sqlText(email)} OR id = ${userId}`;
	return [
		`DELETE FROM session WHERE user_id IN (${owners});`,
		`DELETE FROM account WHERE user_id IN (${owners});`,
		`DELETE FROM user WHERE id IN (${owners});`,
		`INSERT INTO user (id, name, email, email_verified, phone_number, phone_number_verified, bootstrap_admin, created_at, updated_at) VALUES (${userId}, ${sqlText(DEV_ADMIN.name)}, ${sqlText(email)}, 1, ${sqlText(phoneNumber)}, 1, 0, ${now}, ${now});`,
		`INSERT INTO account (id, account_id, provider_id, user_id, password, created_at, updated_at) VALUES (${sqlText(DEV_ADMIN.accountId)}, ${userId}, 'credential', ${userId}, ${sqlText(stored.passwordHash)}, ${now}, ${now});`,
	].join("\n");
}
