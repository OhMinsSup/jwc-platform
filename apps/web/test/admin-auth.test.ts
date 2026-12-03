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
	AUTH_PASSWORD,
	authFixture,
	registerAdmin,
	sessionOf,
	signIn,
} from "./auth-fixture";

describe("관리자 인증 HTTP 계약", () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date("2030-01-01T00:00:00Z"));
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("승인 범위 없는 공개 가입은 계정을 만들거나 문자를 보내지 않는다", async () => {
		const { browser, sms } = authFixture();
		await browser.request("sign-up/email", {
			email: AUTH_EMAIL,
			name: "관리자",
			password: AUTH_PASSWORD,
		});
		const login = await signIn(browser);
		expect(login.status).toBe(401);
		expect(sms).toHaveLength(0);
		await expect(sessionOf(browser)).resolves.toBeNull();
	});

	it("SMS 인증 후 가입해도 자동 로그인하지 않고, 이메일·비밀번호 로그인으로 세션을 발급한다", async () => {
		const fixture = authFixture();
		const registered = await registerAdmin(fixture);
		expect(registered.path).toBe("bootstrap");
		expect(registered.userId).toBeTruthy();
		await expect(sessionOf(fixture.browser)).resolves.toBeNull();
		const login = await signIn(fixture.browser);
		expect(login.ok).toBe(true);
		await expect(sessionOf(fixture.browser)).resolves.toMatchObject({
			user: {
				phoneNumberVerified: true,
				emailVerified: false,
			},
		});
	});
});
