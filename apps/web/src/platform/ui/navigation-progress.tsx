import { useRouterState } from "@tanstack/react-router";
import { useEffect, useRef } from "react";

/**
 * 로더 진행 표시 + 상시 마운트된 polite 라우트 알림 + SPA 전환 포커스 복원.
 * 스크린리더가 동적 알림을 놓치지 않도록 polite 알림 영역은 항상 마운트 상태를 유지한다.
 */
export function NavigationProgress() {
	const { isLoading, pathname } = useRouterState({
		select: (state) => ({
			isLoading: state.isLoading,
			pathname: state.location.pathname,
		}),
	});
	const prevPathRef = useRef<string | null>(null);
	const announcerRef = useRef<HTMLParagraphElement | null>(null);

	// 클라이언트 라우트 전환 완료 시 새 페이지 제목을 알리고 포커스를 본문(<main>)으로 옮긴다.
	useEffect(() => {
		if (prevPathRef.current === null) {
			prevPathRef.current = pathname;
			return;
		}
		if (prevPathRef.current === pathname || isLoading) {
			return;
		}
		prevPathRef.current = pathname;
		const main = document.querySelector<HTMLElement>("main[tabindex='-1']");
		if (main && !main.contains(document.activeElement)) {
			main.focus({ preventScroll: true });
		}
		const title = document.title.trim();
		if (announcerRef.current && title !== "") {
			announcerRef.current.textContent = `${title} 페이지로 이동했습니다.`;
		}
	}, [isLoading, pathname]);

	return (
		<>
			{isLoading && (
				<output
					aria-label="페이지 이동"
					className="bg-primary pointer-events-none fixed inset-x-0 top-0 z-50 h-0.5"
				>
					<span className="sr-only">페이지를 불러오는 중입니다.</span>
				</output>
			)}
			<p
				aria-atomic="true"
				aria-live="polite"
				className="sr-only"
				data-slot="route-announcer"
				ref={announcerRef}
			/>
		</>
	);
}
