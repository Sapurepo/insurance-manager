import "reflect-metadata";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Test } from "@nestjs/testing";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import request from "supertest";
import { vi } from "vitest";
import type { GoogleIdentity } from "../accounts/google.js";
import { GoogleOAuth } from "../accounts/google.js";
import { AppModule } from "../app.module.js";
import { ENV, type Env } from "../config/env.js";
import { configureApp } from "../configureApp.js";
import { DB } from "../database/database.module.js";
import * as schema from "../database/schema.js";

export const TEST_ENV: Env = {
  PORT: 0,
  DATABASE_URL: "postgres://test@localhost/test",
  GOOGLE_CLIENT_ID: "client-id",
  GOOGLE_CLIENT_SECRET: "client-secret",
  WEB_ORIGIN: "http://web.test",
  ADMIN_ORIGIN: "http://admin.test",
  ADMIN_EMAILS: ["boss@example.com"],
  TRIAL_DAYS: 3,
  SESSION_DAYS: 14,
  COOKIE_SECURE: false,
};

export const PLANNER: GoogleIdentity = {
  sub: "sub-planner",
  email: "planner@example.com",
  name: "설계사",
};
export const BOSS: GoogleIdentity = {
  sub: "sub-boss",
  email: "boss@example.com",
  name: "판매자",
};

/** 실제 Postgres(PGlite, 프로세스 안)와 가짜 구글로 앱 전체를 띄운다. */
export async function bootTestApp() {
  const pg = new PGlite();
  const db = drizzle({ client: pg, schema });
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
  });
  // 운영 코드는 pg Pool 을 쓰고 종료 시 $client.end() 를 부른다. PGlite 는 close() 라 맞춰 준다.
  Object.defineProperty(db, "$client", { value: { end: () => pg.close() } });

  const google = {
    authUrl: vi.fn(
      ({ state, codeChallenge }: { state: string; codeChallenge: string }) =>
        `https://google.test/auth?state=${state}&challenge=${codeChallenge}`,
    ),
    exchange: vi.fn(),
  };

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue(TEST_ENV)
    .overrideProvider(DB)
    .useValue(db)
    .overrideProvider(GoogleOAuth)
    .useValue(google)
    .compile();
  const app = configureApp(
    moduleRef.createNestApplication<NestExpressApplication>({
      bodyParser: false,
    }),
  );
  await app.init();

  type Agent = ReturnType<typeof request.agent>;

  /** 구글 로그인 왕복: start 가 준 state 로 callback 을 부른다. */
  async function login(
    agent: Agent,
    appName: "web" | "admin",
    who: GoogleIdentity,
  ) {
    const start = await agent
      .get(`/auth/google/start?app=${appName}`)
      .expect(302);
    const state = new URL(start.headers.location!).searchParams.get("state");
    google.exchange.mockResolvedValueOnce(who);
    return agent.get(`/auth/google/callback?code=abc&state=${state}`);
  }

  /** 로그인까지 마친 요청 도구. */
  async function agentAs(appName: "web" | "admin", who: GoogleIdentity) {
    const agent = request.agent(app.getHttpServer());
    await login(agent, appName, who);
    return agent;
  }

  return { app, pg, google, login, agentAs };
}
