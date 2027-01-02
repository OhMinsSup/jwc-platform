import { Callout } from "@jwc/ui-patterns/components/callout";
import { Button } from "@jwc/ui/components/button";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { ReactNode } from "react";

/**
 * Cloudflare Turnstile(봇 방지) 위젯. 사이트 키가 설정된 경우에만 그린다.
 * 토큰은 1회용이라 제출이 실패하면 reset으로 위젯을 새로 만든다.
 */

const SCRIPT_URL =
	"https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
	remove: (widgetId: string) => void;
	render: (
		container: HTMLElement,
		options: {
			sitekey: string;
			callback: (token: string) => void;
			"expired-callback": () => void;
			"error-callback": () => void;
		},
	) => string;
}

declare global {
	interface Window {
		turnstile?: TurnstileApi;
	}
}

/** 페이지에 한 번만 불러온다. 실패하면 비워서 다시 시도할 수 있게 한다 */
let scriptLoading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
	// oxlint-disable-next-line promise/avoid-new -- 스크립트 load/error 이벤트(콜백 API)를 Promise로 바꾸는 유일한 곳
	scriptLoading ??= new Promise((resolve, reject) => {
		const script = document.createElement("script");
		script.src = SCRIPT_URL;
		script.async = true;
		const fail = () => {
			scriptLoading = null;
			script.remove();
			reject(new Error("Turnstile 스크립트를 불러오지 못했습니다"));
		};
		script.addEventListener("load", () => {
			if (window.turnstile) {
				resolve(window.turnstile);
			} else {
				fail();
			}
		});
		script.addEventListener("error", fail);
		// oxlint-disable-next-line unicorn/prefer-modern-dom-apis -- 앱 tsconfig가 Workers 타입을 함께 읽어 Element.append가 HTMLRewriter 시그니처로 잡힌다 (DOM 노드를 넣을 수 없음)
		document.head.insertAdjacentElement("beforeend", script);
	});
	return scriptLoading;
}

function LoadFailed({ onRetry }: { onRetry: () => void }) {
	return (
		<Callout
			role="alert"
			title="자동 입력 방지 확인을 불러오지 못했습니다"
			tone="danger"
		>
			<p>인터넷 연결을 확인한 뒤 다시 시도해주세요.</p>
			<Button className="mt-2" onClick={onRetry} size="sm" variant="outline">
				다시 시도
			</Button>
		</Callout>
	);
}

/** React 19.2 useEffectEvent로 콜백 변경 시 Turnstile 위젯을 불필요하게 재생성하지 않는다 */
function TurnstileWidget({
	siteKey,
	onRetry,
	onToken,
}: {
	siteKey: string;
	onRetry: () => void;
	onToken: (token: string | null) => void;
}) {
	const container = useRef<HTMLDivElement>(null);
	const [failed, setFailed] = useState(false);
	const handleToken = useEffectEvent(onToken);
	useEffect(() => {
		const widget: { id: string | null; cancelled: boolean } = {
			id: null,
			cancelled: false,
		};
		const mount = async () => {
			const api = await loadTurnstile();
			if (widget.cancelled || !container.current) {
				return;
			}
			widget.id = api.render(container.current, {
				sitekey: siteKey,
				callback: (token) => handleToken(token),
				"expired-callback": () => handleToken(null),
				"error-callback": () => handleToken(null),
			});
		};
		mount().catch(() => {
			if (!widget.cancelled) {
				setFailed(true);
			}
		});
		return () => {
			widget.cancelled = true;
			if (widget.id !== null) {
				window.turnstile?.remove(widget.id);
			}
		};
	}, [siteKey]);
	return failed ? (
		<LoadFailed onRetry={onRetry} />
	) : (
		<div className="min-h-16" ref={container} />
	);
}

export interface HumanCheck {
	/** 제출 가능 여부: 위젯이 없거나 토큰을 받았으면 true */
	ready: boolean;
	/** 제출 실패 후 새 토큰을 받도록 위젯을 다시 만든다 */
	reset: () => void;
	token: string | undefined;
	widget: ReactNode;
}

/** 확인 단계에서 쓰는 봇 방지 상태. 사이트 키가 없으면(미리보기·로컬) 비활성 */
export function useHumanCheck(siteKey: string | null): HumanCheck {
	const [token, setToken] = useState<string | null>(null);
	const [generation, setGeneration] = useState(0);
	if (!siteKey) {
		return {
			ready: true,
			token: undefined,
			reset: () => {
				// 위젯이 없으면 다시 만들 것이 없다
			},
			widget: null,
		};
	}
	const reset = () => {
		setToken(null);
		setGeneration((value) => value + 1);
	};
	return {
		ready: token !== null,
		token: token ?? undefined,
		reset,
		widget: (
			<TurnstileWidget
				key={generation}
				onRetry={reset}
				onToken={setToken}
				siteKey={siteKey}
			/>
		),
	};
}
