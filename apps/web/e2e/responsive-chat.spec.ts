import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";

import { E2E_CHAT_FORM, E2E_FORM } from "./fixture";

const VIEWPORTS = [
	{ name: "초소형 모바일 (320px)", width: 320, height: 568, suffix: "0320" },
	{ name: "모바일 (390px)", width: 390, height: 844, suffix: "0390" },
	{ name: "태블릿 (768px)", width: 768, height: 1024, suffix: "0768" },
	{ name: "데스크톱 (1280px)", width: 1280, height: 800, suffix: "1280" },
] as const;

async function assertNoHorizontalOverflow(page: Page, context: string) {
	const metrics = await page.evaluate(() => ({
		scrollWidth: document.documentElement.scrollWidth,
		innerWidth: window.innerWidth,
	}));
	expect(
		metrics.scrollWidth,
		`${context}: 가로 오버플로(${metrics.scrollWidth} > ${metrics.innerWidth})`,
	).toBeLessThanOrEqual(metrics.innerWidth);
}

async function assertElementInsideViewport(page: Page, selector: string) {
	const box = await page.locator(selector).first().boundingBox();
	expect(box, `${selector}가 화면에 렌더링되어야 합니다`).not.toBeNull();
	if (!box) {
		return;
	}
	const width = page.viewportSize()?.width ?? 0;
	expect(box.x).toBeGreaterThanOrEqual(-1);
	expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
}

for (const viewport of VIEWPORTS) {
	test(`${viewport.name}: 공개 홈·폼·에이전트 채팅에서 가로 깨짐 없이 대화를 완료한다`, async ({
		page,
	}) => {
		await page.setViewportSize({
			width: viewport.width,
			height: viewport.height,
		});

		await page.goto("/");
		await page.waitForLoadState("networkidle");
		await assertNoHorizontalOverflow(page, `${viewport.name} /`);

		await page.goto(`/f/${E2E_FORM.slug}`);
		await page.waitForLoadState("networkidle");
		await assertNoHorizontalOverflow(
			page,
			`${viewport.name} /f/${E2E_FORM.slug}`,
		);

		await page.goto(`/f/${E2E_CHAT_FORM.slug}`);
		await page.waitForLoadState("networkidle");
		await assertNoHorizontalOverflow(page, `${viewport.name} chat-prompt`);
		await assertElementInsideViewport(page, ".ob-header");
		await assertElementInsideViewport(page, ".ob-prompt-card");

		await page.getByRole("radio", { name: /전 일정 참석/u }).click();
		await assertElementInsideViewport(page, ".ob-composer");
		await page.locator("#chat-field-name").fill("홍길동");
		await page.getByRole("button", { name: "답변 보내기" }).click();

		// 잘못된 전화번호로 OpenBot ComposerStack 오류 드로어가 깨지지 않는지 확인
		await page.locator("#chat-field-phone").fill("010-12");
		await page.getByRole("button", { name: "답변 보내기" }).click();
		await expect(page.getByRole("alert")).toBeVisible();
		await assertElementInsideViewport(page, ".ob-composer-stack");

		await page.locator("#chat-field-phone").fill(`010-7777-${viewport.suffix}`);
		await page.getByRole("button", { name: "답변 보내기" }).click();

		// DateTimePicker 회귀 검사: 날짜 버튼이 좁은 화면에서도 1글자로 찌그러지지 않고 넉넉한 폭을 유지한다
		const dateTrigger = page.locator("#chat-field-pickup_at");
		await expect(dateTrigger).toBeVisible();
		const dateBox = await dateTrigger.boundingBox();
		expect(dateBox?.width ?? 0).toBeGreaterThanOrEqual(180);
		await page.getByRole("button", { name: "건너뛰기" }).click();

		// 스크롤 회귀 검사: 새 질문(장문)과 입력창이 화면 안에 자연스럽게 들어온다
		await expect(page.locator("#chat-field-memo")).toBeVisible();
		await assertElementInsideViewport(page, ".ob-composer");
		await page.locator("#chat-field-memo").fill("모바일과 태블릿 테스트입니다");
		await page.getByRole("button", { name: "답변 보내기" }).click();

		await expect(page.getByText("모든 항목을 입력해 주셨어요")).toBeVisible();
		await assertNoHorizontalOverflow(page, `${viewport.name} chat-review`);

		await page.getByRole("button", { name: "제출하기" }).click();
		await expect(
			page.getByText(/신청이 완료되었습니다|신청 내용이 수정되었습니다/u),
		).toBeVisible();
		await expect(
			page.getByRole("link", { name: "네이버 지도에서 광림수도원 길찾기" }),
		).toBeVisible();
		await expect(
			page.getByRole("link", { name: "카카오맵에서 광림수도원 길찾기" }),
		).toBeVisible();
		await page.getByRole("link", { name: "신청 내역 보기" }).click();
		await expect(
			page.getByRole("heading", { name: "신청 내역" }),
		).toBeVisible();
		await assertNoHorizontalOverflow(page, `${viewport.name} receipt`);
	});
}

test("컨테이너 쿼리: 320px 초소형 화면과 1280px 데스크톱에서 채팅 컴포저·헤더가 의도대로 전환된다", async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page.goto(`/f/${E2E_CHAT_FORM.slug}`);
	await page.waitForLoadState("networkidle");
	await expect(page.locator(".ob-header-subtitle")).toBeHidden();
	await page.getByRole("radio", { name: /전 일정 참석/u }).click();
	await expect(page.locator(".ob-composer-icon-pill")).toBeHidden();

	await page.setViewportSize({ width: 1280, height: 800 });
	await expect(page.locator(".ob-header-subtitle")).toBeVisible();
	await expect(page.locator(".ob-composer-icon-pill")).toBeVisible();
});

test("Bird 플로팅 헤더의 좌측 내비게이션 드로어·에이전트 허브·길찾기와 localStorage 새로고침 하이드레이션이 정상 동작한다", async ({
	page,
}) => {
	const hydrationErrors: string[] = [];
	page.on("pageerror", (error) => hydrationErrors.push(error.message));
	page.on("console", (message) => {
		if (
			message.type() === "error" &&
			/hydration|did not match/iu.test(message.text())
		) {
			hydrationErrors.push(message.text());
		}
	});

	await page.emulateMedia({ colorScheme: "dark" });
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/f/${E2E_CHAT_FORM.slug}`);
	await page.waitForLoadState("networkidle");

	await page.getByRole("radio", { name: /전 일정 참석/u }).click();
	await page.locator("#chat-field-name").fill("홍길동");
	await page.getByRole("button", { name: "답변 보내기" }).click();
	await expect(page.locator("#chat-field-phone")).toBeVisible();

	// unstorage(localStorageDriver) 저장 후 새로고침해도 SSR 하이드레이션 오류 없이 입력한 답변이 복원된다
	const savedDraft = await page.evaluate(
		(slug) => localStorage.getItem(`jwc-form-drafts:${slug}`),
		E2E_CHAT_FORM.slug,
	);
	expect(savedDraft).toContain("홍길동");
	await page.reload();
	await page.waitForLoadState("networkidle");
	await expect(page.locator("#chat-field-phone")).toBeVisible();
	expect(hydrationErrors).toStrictEqual([]);

	await page.getByRole("button", { name: "대화 메뉴 열기" }).click();
	await expect(
		page.getByRole("navigation", { name: "신청 단계" }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "네이버 지도에서 광림수도원 길찾기" }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "카카오맵에서 광림수도원 길찾기" }),
	).toBeVisible();
	await expect(
		page
			.getByRole("region", { name: "입력한 답변" })
			.getByRole("button", { name: /홍길동/u }),
	).toBeVisible();
	await page.getByRole("button", { name: "에이전트 정보 열기" }).click();

	await expect(
		page.getByRole("heading", { name: "확인할 항목" }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "네이버 지도에서 광림수도원 길찾기" }),
	).toBeVisible();
	await expect(
		page.getByRole("link", { name: "카카오맵에서 광림수도원 길찾기" }),
	).toBeVisible();
	await page.getByRole("radio", { name: "신청서 안내" }).click();
	await expect(
		page.getByRole("heading", { name: "신청서 안내" }),
	).toBeVisible();
	await page.getByRole("radio", { name: "대화 도구" }).click();
	await expect(page.getByRole("heading", { name: "대화 도구" })).toBeVisible();
	await page.getByRole("button", { name: "닫기" }).click();
});

test("에이전트 모드 전체 상호작용: 빈 선택값 전송·새로고침 건너뜀 유지·답변 수정/취소·장문 줄바꿈/Enter·초기화가 정상 동작한다", async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 844 });
	await page.goto(`/f/${E2E_CHAT_FORM.slug}`);
	await page.waitForLoadState("networkidle");

	// 1. 선택지 → 단답 → 휴대전화 입력
	await page.getByRole("radio", { name: /전 일정 참석/u }).click();
	await page.locator("#chat-field-name").fill("이영희");
	await page.locator("#chat-field-name").press("Enter");
	await page.locator("#chat-field-phone").fill("010-8888-1234");
	await page.locator("#chat-field-phone").press("Enter");

	// 2. 선택 질문(pickup_at)을 빈 값으로 "선택 완료" 눌러도 멈추지 않고 건너뜀 처리 → 다음 질문(memo)으로 이동
	await expect(page.locator("#chat-field-pickup_at")).toBeVisible();
	await page.getByRole("button", { name: "선택 완료" }).click();
	await expect(page.locator("#chat-field-memo")).toBeVisible();

	// 3. 새로고침 후에도 건너뛴 pickup_at으로 되돌아가지 않고 memo에 머문다
	await page.reload();
	await page.waitForLoadState("networkidle");
	await expect(page.locator("#chat-field-memo")).toBeVisible();

	// 4. 이전 답변 말풍선 눌러 수정 진입 → 수정 취소 → 다시 수정해 값 변경
	await page.getByRole("button", { name: /이영희/u }).click();
	await expect(page.getByText("답변 수정 중", { exact: true })).toBeVisible();
	await page.getByRole("button", { name: "수정 취소" }).click();
	await expect(page.locator("#chat-field-memo")).toBeVisible();

	await page.getByRole("button", { name: /이영희/u }).click();
	await page.locator("#chat-field-name").fill("김영희");
	await page.getByRole("button", { name: "답변 수정 완료" }).click();
	await expect(page.getByRole("button", { name: /김영희/u })).toBeVisible();

	// 5. 장문에서 Shift+Enter로 줄바꿈, Enter로 전송 → 확인 화면 진입
	const memo = page.locator("#chat-field-memo");
	await memo.fill("첫째 줄");
	await memo.press("Shift+Enter");
	await memo.pressSequentially("둘째 줄");
	await memo.press("Enter");
	await expect(page.getByText("모든 항목을 입력해 주셨어요")).toBeVisible();
	await expect(
		page.getByRole("definition").filter({ hasText: "첫째 줄\n둘째 줄" }),
	).toBeVisible();

	// 6. 좌측 드로어 "처음부터 다시" 클릭 시 첫 질문으로 돌아가고 로컬 초안이 비워진다
	await page.getByRole("button", { name: "대화 메뉴 열기" }).click();
	await page.getByRole("button", { name: "처음부터 다시" }).click();
	await expect(
		page.getByRole("radio", { name: /전 일정 참석/u }),
	).toBeVisible();
	const cleared = await page.evaluate(
		(slug) => ({
			draft: localStorage.getItem(`jwc-form-drafts:${slug}`),
			skipped: localStorage.getItem(`jwc-form-drafts:${slug}:skipped`),
		}),
		E2E_CHAT_FORM.slug,
	);
	expect(cleared).toStrictEqual({ draft: null, skipped: null });
});
