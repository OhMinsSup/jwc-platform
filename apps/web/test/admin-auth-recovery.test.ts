import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import {
	AUTH_EMAIL,
	AUTH_PHONE,
	sessionOf,
	signIn,
	verifiedAdmin,
} from "./auth-fixture";

const NEW_PASSWORD = "new-test-only-strong-password-2026";

describe("관리자 인증 복구", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date("2030-01-01T00:00:00Z"));
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("비밀번호 재설정은 세션을 폐기하고 인증번호를 다시 쓸 수 없으며 새 비밀번호로 로그인된다", async () => {
		const { browser, sms, phone } = await verifiedAdmin();
		await phone.requestReset({ email: AUTH_EMAIL, phoneNumber: AUTH_PHONE });
		const code = sms.at(-1)?.code;
		if (!code) {
			throw new Error("인증 문자가 없습니다");
		}
		await phone.resetPassword({
			email: AUTH_EMAIL,
			phoneNumber: AUTH_PHONE,
			code,
			password: NEW_PASSWORD,
		});

		await expect(sessionOf(browser)).resolves.toBeNull();
		await expect(
			phone.resetPassword({
				email: AUTH_EMAIL,
				phoneNumber: AUTH_PHONE,
				code,
				password: NEW_PASSWORD,
			}),
		).rejects.toThrow("인증할 수 없습니다");
		const login = await signIn(browser, NEW_PASSWORD);
		expect(login.ok).toBe(true);
		await expect(sessionOf(browser)).resolves.toMatchObject({
			user: { email: AUTH_EMAIL, phoneNumberVerified: true },
		});
	});
});
