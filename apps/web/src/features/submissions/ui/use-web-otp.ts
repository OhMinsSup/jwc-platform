import { useCallback, useEffect, useRef } from "react";

import { isValidLookupCode, normalizeLookupCode } from "../domain/lookup";

interface OtpCredentialResult {
	code?: string;
}

interface OtpCredentialRequestOptions extends CredentialRequestOptions {
	otp: { transport: readonly ["sms"] };
}

function supportsWebOtp(): boolean {
	return (
		typeof window !== "undefined" &&
		"OTPCredential" in window &&
		typeof navigator !== "undefined" &&
		typeof navigator.credentials?.get === "function"
	);
}

function readOtpCode(credential: unknown): string | null {
	if (typeof credential !== "object" || credential === null) {
		return null;
	}
	const raw = (credential as OtpCredentialResult).code;
	if (typeof raw !== "string") {
		return null;
	}
	const normalized = normalizeLookupCode(raw);
	return isValidLookupCode(normalized) ? normalized : null;
}

/**
 * WebOTP API(OTPCredential)로 SMS 인증번호를 자동 수신한다.
 * 지원하지 않는 브라우저(iOS Safari·Firefox 등)는 안전하게 건너뛰고 input[autocomplete="one-time-code"]로 동작한다.
 * 수동 제출·재요청·언마운트 시 진행 중인 요청을 AbortController로 즉시 정리한다.
 */
export function useWebOtp(
	challengeId: string | null,
	onReceive: (code: string) => void,
): { abort: () => void } {
	const abortRef = useRef<AbortController | null>(null);
	const onReceiveRef = useRef(onReceive);

	// 최신 콜백 참조를 유지해 WebOTP 구독을 불필요하게 재시작하지 않는다
	useEffect(() => {
		onReceiveRef.current = onReceive;
	}, [onReceive]);

	const abort = useCallback(() => {
		abortRef.current?.abort();
		abortRef.current = null;
	}, []);

	// 브라우저 외부 시스템(WebOTP Credentials API) 구독·해제
	useEffect(() => {
		if (!challengeId || !supportsWebOtp()) {
			return () => {
				// 미지원 환경 또는 대기 단계가 아니면 해제할 구독이 없다
			};
		}
		const controller = new AbortController();
		abortRef.current = controller;
		const options: OtpCredentialRequestOptions = {
			otp: { transport: ["sms"] },
			signal: controller.signal,
		};
		navigator.credentials
			.get(options)
			.then((credential) => {
				if (controller.signal.aborted) {
					return false;
				}
				const code = readOtpCode(credential);
				if (code) {
					onReceiveRef.current(code);
				}
				return true;
			})
			.catch(() => false);
		return () => {
			controller.abort();
			if (abortRef.current === controller) {
				abortRef.current = null;
			}
		};
	}, [challengeId]);

	return { abort };
}
