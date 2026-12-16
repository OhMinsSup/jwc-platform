// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vite-plus/test";

import {
	DEFAULT_RETREAT_VENUE,
	kakaoMapDirectionsUrl,
	naverMapDirectionsUrl,
	VenueDirections,
} from "../src/components/map-directions";

function linkAttrs(link: HTMLElement) {
	return {
		href: link.getAttribute("href"),
		rel: link.getAttribute("rel"),
		target: link.getAttribute("target"),
	};
}

describe("VenueDirections (광림수도원 네이버·카카오맵 길찾기)", () => {
	afterEach(cleanup);

	it("광림수도원 좌표로 네이버 지도·카카오맵 길찾기 URL을 정확히 만든다", () => {
		const naver = naverMapDirectionsUrl();
		const kakao = kakaoMapDirectionsUrl();

		expect(naver).toBe(
			"https://map.naver.com/p/directions/-/14160812.46,4489967.26,%EA%B4%91%EB%A6%BC%EC%88%98%EB%8F%84%EC%9B%90,,/-/car",
		);
		expect(kakao).toBe(
			`https://map.kakao.com/link/to/${encodeURIComponent(DEFAULT_RETREAT_VENUE.name)},${DEFAULT_RETREAT_VENUE.lat},${DEFAULT_RETREAT_VENUE.lng}`,
		);
	});

	it("card·compact·icons 변형 모두 새 탭 안전 속성과 길찾기 링크를 렌더링한다", () => {
		for (const variant of ["card", "compact", "icons"] as const) {
			const { unmount } = render(<VenueDirections variant={variant} />);
			const naverLink = screen.getByRole("link", {
				name: "네이버 지도에서 광림수도원 길찾기",
			});
			const kakaoLink = screen.getByRole("link", {
				name: "카카오맵에서 광림수도원 길찾기",
			});

			expect(linkAttrs(naverLink)).toStrictEqual({
				href: naverMapDirectionsUrl(),
				rel: "noopener noreferrer",
				target: "_blank",
			});
			expect(linkAttrs(kakaoLink)).toStrictEqual({
				href: kakaoMapDirectionsUrl(),
				rel: "noopener noreferrer",
				target: "_blank",
			});
			unmount();
		}
	});
});
