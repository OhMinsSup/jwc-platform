import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vite-plus/test";

import { Callout } from "../src/components/callout";
import { StatusBadge } from "../src/components/status-badge";

describe(StatusBadge, () => {
	it("의미 어조에 맞는 배지·점 토큰과 툴팁을 렌더링한다", () => {
		const { container } = render(
			<StatusBadge hint="신청을 받고 있음" label="접수 중" tone="positive" />,
		);
		const badge = screen.getByText("접수 중");
		expect(badge.getAttribute("title")).toBe("신청을 받고 있음");
		expect(badge.className).toContain("bg-success-soft");
		expect(badge.className).toContain("text-success-ink");
		expect(container.querySelector(".bg-success")).not.toBeNull();
	});

	it("기본 어조는 neutral이고 showDot=false면 상태 점을 생략한다", () => {
		const { container } = render(<StatusBadge label="초안" showDot={false} />);
		const badge = screen.getByText("초안");
		expect(badge.className).toContain("bg-muted");
		expect(container.querySelector("span[aria-hidden]")).toBeNull();
	});
});

describe(Callout, () => {
	it("어조에 맞는 Montage SectionMessage 표면과 역할·제목을 렌더링한다", () => {
		render(
			<Callout role="alert" title="저장 실패" tone="danger">
				<p>네트워크를 확인해주세요.</p>
			</Callout>,
		);
		const alert = screen.getByRole("alert");
		expect(alert.className).toContain("bg-destructive-soft");
		expect(alert.className).toContain("border-destructive-line");
		expect(screen.getByText("저장 실패")).toBeDefined();
		expect(screen.getByText("네트워크를 확인해주세요.")).toBeDefined();
	});
});
