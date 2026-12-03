import type { NestExpressApplication } from "@nestjs/platform-express";

/** main 과 테스트가 같은 설정으로 앱을 띄우게 한다. */
export function configureApp(app: NestExpressApplication) {
  // 상품 자료팩(상품 수백 개의 JSON)은 기본 한도 100kb 를 넘는다.
  app.useBodyParser("json", { limit: "5mb" });
  app.enableShutdownHooks();
  return app;
}
