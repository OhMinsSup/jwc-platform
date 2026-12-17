import { defineConfig } from "drizzle-kit";

/** `pnpm -C apps/sms-relay db:generate`: 스키마 변경을 drizzle/ 아래 SQL 마이그레이션으로 만든다 */
export default defineConfig({
	dialect: "sqlite",
	schema: "./src/server/db/schema.ts",
	out: "./drizzle",
});
