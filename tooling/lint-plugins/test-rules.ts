import type { OxlintConfig } from "vite-plus/lint";

/** 단위 테스트와 E2E 파일이 함께 쓰는 린트 예외 (vite.config.ts의 overrides에서 펼친다) */
export const TEST_FILE_RULES: OxlintConfig["rules"] = {
	// 테스트는 시나리오 단위로 길어진다 (함수 길이 제한은 제품 코드 기준)
	"max-lines-per-function": "off",
	// Ultracite 8.4가 새로 켠 빈 줄 규칙. 준비·실행·단언을 붙여 쓰는 짧은 테스트가 많아 천여 곳의 줄만 늘고
	// 결함을 찾아 주지는 않는다. 나머지 padding-around 규칙(describe·test 등)은 그대로 검사한다.
	"vitest/padding-around-after-each-blocks": "off",
	"vitest/padding-around-before-each-blocks": "off",
	"vitest/padding-around-expect-groups": "off",
};
