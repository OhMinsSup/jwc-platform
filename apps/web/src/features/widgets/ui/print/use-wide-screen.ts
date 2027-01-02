import { useSyncExternalStore } from "react";

const QUERY = "(min-width: 64rem)";

function subscribe(onChange: () => void): () => void {
	const media = matchMedia(QUERY);
	media.addEventListener("change", onChange);
	return () => media.removeEventListener("change", onChange);
}

/** Tailwind의 lg와 같은 너비. 서버는 너비를 몰라 null이고, 그동안은 둘 다 그려 CSS로 하나를 숨긴다 */
export function useWideScreen(): boolean | null {
	return useSyncExternalStore(
		subscribe,
		() => matchMedia(QUERY).matches,
		() => null,
	);
}
