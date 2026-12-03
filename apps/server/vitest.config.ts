import swc from "unplugin-swc";
import { defineConfig } from "vitest/config";

// Nest DI는 데코레이터 메타데이터(emitDecoratorMetadata)가 필요한데 esbuild는 이를 내보내지 않아 SWC로 변환한다.
export default defineConfig({
  plugins: [swc.vite({ module: { type: "es6" } })],
  test: {
    name: "server",
    root: import.meta.dirname,
    environment: "node",
    include: ["src/**/*.test.ts"],
    // e2e 는 beforeAll 에서 PGlite 를 띄우고 마이그레이션까지 해서, 느린 PC(보안 프로그램 등)에서는
    // 기본 10초를 넘겨 테스트 내용과 상관없이 실패한다.
    hookTimeout: 60_000,
  },
});
