import { bindViewport } from "@ui-sdk/core";
import { useEffect } from "react";

/**
 * 화면 키보드·보이는 영역을 <html>에 CSS 변수로 알린다 (`@ui-sdk/core`의 bindViewport 어댑터).
 *
 * - `--keyboard-inset`: 키보드가 페이지 아래를 덮는 높이. 화면을 줄이는 브라우저(Android `resizes-content`)는 0,
 *   화면을 줄이지 않고 덮는 브라우저(iOS Safari·일부 WebView)는 덮인 만큼.
 * - `--visual-viewport-height` · `--visual-viewport-top`: 지금 눈에 보이는 영역의 높이와 iOS가 밀어 올린 거리.
 * - `data-keyboard`: 입력 중 화면 키보드가 열려 있는 동안만 붙는다 (마우스 환경에서는 붙지 않는다).
 *
 * 앱 루트에서 한 번만 호출한다. 여러 곳에서 같은 요소에 걸면 먼저 정리한 쪽이 변수를 지운다.
 */
export function useDocumentViewport(): void {
	useEffect(() => bindViewport(document.documentElement), []);
}
