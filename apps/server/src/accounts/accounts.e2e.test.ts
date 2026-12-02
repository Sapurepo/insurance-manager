import "reflect-metadata";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../app.module.js";
import { ENV, type Env } from "../config/env.js";
import { DB } from "../database/database.module.js";
import * as schema from "../database/schema.js";
import { GoogleOAuth, type GoogleIdentity } from "./google.js";

const env: Env = {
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

const PLANNER: GoogleIdentity = {
  sub: "sub-planner",
  email: "planner@example.com",
  name: "설계사",
};
const BOSS: GoogleIdentity = {
  sub: "sub-boss",
  email: "boss@example.com",
  name: "판매자",
};

let app: INestApplication;
let pg: PGlite;
const google = { authUrl: vi.fn(), exchange: vi.fn() };

beforeEach(async () => {
  pg = new PGlite();
  const db = drizzle({ client: pg, schema });
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
  });
  // 운영 코드는 pg Pool 을 쓰고 종료 시 $client.end() 를 부른다. PGlite 는 close() 라 맞춰 준다.
  Object.defineProperty(db, "$client", { value: { end: () => pg.close() } });

  google.authUrl.mockImplementation(
    ({ state, codeChallenge }: { state: string; codeChallenge: string }) =>
      `https://google.test/auth?state=${state}&challenge=${codeChallenge}`,
  );
  google.exchange.mockReset();

  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue(env)
    .overrideProvider(DB)
    .useValue(db)
    .overrideProvider(GoogleOAuth)
    .useValue(google)
    .compile();
  app = moduleRef.createNestApplication();
  await app.init();
});

afterEach(async () => {
  await app.close();
});

/** 구글 로그인 왕복: start 가 준 state 로 callback 을 부른다. */
async function login(
  agent: ReturnType<typeof request.agent>,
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

describe("구글 로그인", () => {
  it("첫 로그인은 3일 체험으로 시작하고 앱으로 돌아간다", async () => {
    const agent = request.agent(app.getHttpServer());
    const res = await login(agent, "web", PLANNER);
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe("http://web.test/");

    const me = await agent.get("/me").expect(200);
    expect(me.body).toMatchObject({
      email: "planner@example.com",
      isAdmin: false,
      access: { status: "trial", daysLeft: 3, canWrite: true },
    });
  });

  it("PKCE — 구글에 보낸 challenge 는 교환 때 쓴 verifier 의 SHA-256 이다", async () => {
    const agent = request.agent(app.getHttpServer());
    const start = await agent.get("/auth/google/start?app=web");
    const challenge = new URL(start.headers.location!).searchParams.get(
      "challenge",
    );
    await login(agent, "web", PLANNER);
    const { codeVerifier, redirectUri } = google.exchange.mock.calls.at(-1)![0];
    expect(redirectUri).toBe("http://web.test/api/auth/google/callback");
    // 두 번째 start 가 새 verifier 를 만들었으므로 마지막 start 기준으로 다시 확인
    const last = google.authUrl.mock.calls.at(-1)![0].codeChallenge;
    expect(createHash("sha256").update(codeVerifier).digest("base64url")).toBe(
      last,
    );
    expect(challenge).not.toBe(last);
  });

  it("세션 쿠키 원문은 DB 에 없고 해시만 남는다", async () => {
    const agent = request.agent(app.getHttpServer());
    const res = await login(agent, "web", PLANNER);
    const sid = /sid=([^;]+)/.exec(res.headers["set-cookie"]!.toString())![1]!;
    expect(res.headers["set-cookie"]!.toString()).toMatch(/HttpOnly/);
    const { rows } = await pg.query<{ id_hash: string }>(
      "select id_hash from sessions",
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]!.id_hash).not.toBe(sid);
    expect(rows[0]!.id_hash).toBe(
      createHash("sha256").update(sid).digest("base64url"),
    );
  });

  it("state 가 다르면 세션 없이 로그인 화면으로 돌려보낸다", async () => {
    const agent = request.agent(app.getHttpServer());
    await agent.get("/auth/google/start?app=web").expect(302);
    const res = await agent.get("/auth/google/callback?code=abc&state=forged");
    expect(res.headers.location).toBe("http://web.test/login?error=denied");
    expect(google.exchange).not.toHaveBeenCalled();
    await agent
      .get("/me")
      .expect(401, { code: "UNAUTHORIZED", message: "로그인이 필요해요." });
  });

  it("start 없이 callback 만 오면 400", async () => {
    const res = await request(app.getHttpServer()).get(
      "/auth/google/callback?code=abc&state=x",
    );
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("BAD_REQUEST");
  });

  it("정해진 앱 외의 값은 거절한다(오픈 리다이렉트 방지)", async () => {
    await request(app.getHttpServer())
      .get("/auth/google/start?app=evil")
      .expect(400);
  });

  it("다시 로그인해도 체험이 새로 시작되지 않는다", async () => {
    const agent = request.agent(app.getHttpServer());
    await login(agent, "web", PLANNER);
    const first = (await agent.get("/me")).body.access.trialEndsAt;
    await login(agent, "web", { ...PLANNER, name: "새 이름" });
    const me = (await agent.get("/me")).body;
    expect(me.access.trialEndsAt).toBe(first);
    expect(me.name).toBe("새 이름");
  });

  it("로그아웃하면 세션이 끊긴다", async () => {
    const agent = request.agent(app.getHttpServer());
    await login(agent, "web", PLANNER);
    await agent.post("/auth/logout").expect(204);
    await agent.get("/me").expect(401);
  });
});

describe("판매자 권한", () => {
  it("판매자 앱에 판매자가 아닌 계정은 세션 없이 거절", async () => {
    const agent = request.agent(app.getHttpServer());
    const res = await login(agent, "admin", PLANNER);
    expect(res.headers.location).toBe(
      "http://admin.test/login?error=forbidden",
    );
    await agent.get("/me").expect(401);
  });

  it("설계사 세션으로 판매자 API 는 403", async () => {
    const agent = request.agent(app.getHttpServer());
    await login(agent, "web", PLANNER);
    const res = await agent.get("/admin/subscribers").expect(403);
    expect(res.body.code).toBe("FORBIDDEN");
  });

  it("입금 확인 → 정식, 되돌리기 → 체험, 정지 → 세션 끊김·읽기 전용", async () => {
    const planner = request.agent(app.getHttpServer());
    await login(planner, "web", PLANNER);
    const boss = request.agent(app.getHttpServer());
    expect((await login(boss, "admin", BOSS)).headers.location).toBe(
      "http://admin.test/",
    );

    const find = async () =>
      (
        (await boss.get("/admin/subscribers").expect(200)).body as {
          email: string;
        }[]
      ).find((s) => s.email === PLANNER.email) as {
        id: string;
        access: { status: string; activeUntil: string };
        payments: { id: string; confirmedBy: string }[];
      };

    const { id } = await find();
    await boss
      .post(`/admin/subscribers/${id}/payments`)
      .send({ depositorName: "홍길동", amount: 30000 })
      .expect(204);
    let sub = await find();
    expect(sub.access.status).toBe("active");
    expect(sub.payments[0]!.confirmedBy).toBe("boss@example.com");
    expect((await planner.get("/me")).body.access.status).toBe("active");

    await boss
      .post(`/admin/payments/${sub.payments[0]!.id}/revert`)
      .expect(204);
    sub = await find();
    expect(sub.access.status).toBe("trial");

    await boss.post(`/admin/subscribers/${id}/block`).expect(204);
    await planner.get("/me").expect(401);
    await login(planner, "web", PLANNER);
    expect((await planner.get("/me")).body.access).toMatchObject({
      status: "blocked",
      canWrite: false,
    });

    await boss.post(`/admin/subscribers/${id}/unblock`).expect(204);
    expect((await planner.get("/me")).body.access.status).toBe("trial");
  });

  it("잘못된 입금 입력은 VALIDATION_ERROR 와 필드 메시지", async () => {
    const boss = request.agent(app.getHttpServer());
    await login(boss, "admin", BOSS);
    const { id } = (await boss.get("/admin/subscribers")).body[0];
    const res = await boss
      .post(`/admin/subscribers/${id}/payments`)
      .send({ depositorName: "", amount: -1 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    expect(Object.keys(res.body.details.fields)).toEqual(
      expect.arrayContaining(["depositorName", "amount"]),
    );
  });

  it("판매자 설정은 설계사의 입금 안내로 보인다", async () => {
    const boss = request.agent(app.getHttpServer());
    await login(boss, "admin", BOSS);
    const s = {
      bankAccount: "테스트은행 000-000",
      contact: "카카오톡 채널",
      monthlyPrice: 30000,
    };
    await boss.put("/admin/settings").send(s).expect(204);

    const planner = request.agent(app.getHttpServer());
    await login(planner, "web", PLANNER);
    await planner.get("/billing").expect(200, s);
  });
});
