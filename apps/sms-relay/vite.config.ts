import { defineConfig } from "vite-plus";

/**
 * 중계 서버 빌드: Node용 파일 하나(dist/main.js)로 묶는다.
 * 의존성까지 모두 넣어(noExternal) 컨테이너에 node_modules 없이 이 파일만 복사한다.
 */
export default defineConfig({
	build: {
		ssr: "src/main.ts",
		outDir: "dist",
		target: "node24",
		emptyOutDir: true,
	},
	ssr: { noExternal: true, target: "node" },
	test: { name: "sms-relay" },
});
