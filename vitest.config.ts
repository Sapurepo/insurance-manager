import { fileURLToPath } from "node:url";
import path from "node:path";
import { defineConfig } from "vitest/config";

const dirname = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(dirname, "apps/web/src"),
    },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "web",
          environment: "jsdom",
          globals: true,
          setupFiles: ["./vitest.setup.ts"],
          include: [
            "apps/**/*.{test,spec}.{ts,tsx}",
            "packages/**/*.{test,spec}.{ts,tsx}",
          ],
          exclude: [
            "**/.next/**",
            "**/.turbo/**",
            "**/dist/**",
            "**/node_modules/**",
            // server 는 Node 환경 + SWC(데코레이터 메타데이터)가 필요해 자체 설정으로 돈다.
            "apps/server/**",
          ],
        },
      },
      "apps/server/vitest.config.ts",
    ],
  },
});
