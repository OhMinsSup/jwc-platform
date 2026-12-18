// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import {
	afterEach,
	beforeEach,
	describe,
	expect,
	it,
	vi,
} from "vite-plus/test";

import {
	composeLookupCodeSms,
	extractOtpHost,
	rankLookupSubmissions,
} from "../src/features/submissions/domain/lookup";
import { useWebOtp } from "../src/features/submissions/ui/use-web-otp";

function fakeOtpCredential() {
	// feature-detection stub
}

function Harness(props: {
	challengeId: string | null;
	onReceive: (code: string) => void;
}) {
	useWebOtp(props.challengeId, props.onReceive);
	return null;
}

describe(useWebOtp, () => {
	let container: HTMLDivElement;
	let root: ReturnType<typeof createRoot>;

	beforeEach(() => {
		vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
		container = document.createElement("div");
		// oxlint-disable-next-line unicorn/prefer-modern-dom-apis -- Workers HTMLRewriter 타입 충돌 회피
		document.body.insertAdjacentElement("beforeend", container);
		root = createRoot(container);
	});

	afterEach(async () => {
		await act(async () => {
			root.unmount();
			await Promise.resolve();
		});
		container.remove();
		Reflect.deleteProperty(window, "OTPCredential");
		vi.unstubAllGlobals();
	});

	it("WebOTP 지원 브라우저에서 인증번호를 수신하면 정규화된 6자리를 콜백으로 전달한다", async () => {
		const get = vi
			.fn<(opts: CredentialRequestOptions) => Promise<{ code: string }>>()
			.mockResolvedValue({ code: "482910" });
		Object.defineProperty(window, "OTPCredential", {
			configurable: true,
			value: fakeOtpCredential,
		});
		Object.defineProperty(navigator, "credentials", {
			configurable: true,
			value: { get },
		});
		const onReceive = vi.fn<(code: string) => void>();

		await act(async () => {
			root.render(createElement(Harness, { challengeId: "ch-1", onReceive }));
			await Promise.resolve();
		});

		expect(get).toHaveBeenCalledOnce();
		expect(onReceive).toHaveBeenCalledExactlyOnceWith("482910");
	});

	it("언마운트 시 진행 중인 WebOTP 요청의 AbortSignal을 중단한다", async () => {
		let capturedSignal: AbortSignal | undefined;
		const get = vi.fn<(opts: CredentialRequestOptions) => Promise<null>>(
			(opts) =>
				// oxlint-disable-next-line promise/avoid-new -- 언마운트 abort 검증을 위해 미완료 Promise를 유지한다
				new Promise<null>(() => {
					capturedSignal = opts.signal;
				}),
		);
		Object.defineProperty(window, "OTPCredential", {
			configurable: true,
			value: fakeOtpCredential,
		});
		Object.defineProperty(navigator, "credentials", {
			configurable: true,
			value: { get },
		});

		await act(async () => {
			root.render(
				createElement(Harness, {
					challengeId: "ch-2",
					onReceive: vi.fn<(code: string) => void>(),
				}),
			);
			await Promise.resolve();
		});
		expect(capturedSignal?.aborted).toBe(false);

		await act(async () => {
			root.unmount();
			await Promise.resolve();
		});
		expect(capturedSignal?.aborted).toBe(true);
	});

	it("WebOTP·iOS 자동 완성용 호스트 추출과 @도메인 #코드 문자 본문을 만든다", () => {
		expect(extractOtpHost("https://forms.example.org:8443/path")).toBe(
			"forms.example.org",
		);
		expect(composeLookupCodeSms("Formpass", "482910")).toBe(
			"[Formpass] 인증번호 [482910] (5분 유효)",
		);
		expect(
			composeLookupCodeSms("Formpass", "482910", "forms.example.org"),
		).toBe(
			"[Formpass] 인증번호 [482910] (5분 유효)\n\n@forms.example.org #482910",
		);
	});

	it("공백이 섞인 호스트를 반복 호출해도 일관되게 무시하고, 중복 submissionId를 제거한다", () => {
		expect(composeLookupCodeSms("Formpass", "123456", "bad host")).toBe(
			"[Formpass] 인증번호 [123456] (5분 유효)",
		);
		expect(composeLookupCodeSms("Formpass", "123456", "bad host")).toBe(
			"[Formpass] 인증번호 [123456] (5분 유효)",
		);
		const ranked = rankLookupSubmissions([
			{
				editable: true,
				formSlug: "a",
				formTitle: "A",
				submissionId: "sub-1",
				submittedAt: 100,
			},
			{
				editable: true,
				formSlug: "a",
				formTitle: "A",
				submissionId: "sub-1",
				submittedAt: 200,
			},
			{
				editable: true,
				formSlug: "b",
				formTitle: "B",
				submissionId: "sub-2",
				submittedAt: 150,
			},
		]);
		expect(ranked.map((item) => item.submissionId)).toStrictEqual([
			"sub-1",
			"sub-2",
		]);
		expect(ranked[0]?.submittedAt).toBe(200);
	});
});
