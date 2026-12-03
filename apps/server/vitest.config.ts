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
  },
});
