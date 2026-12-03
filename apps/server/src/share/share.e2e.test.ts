import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bootTestApp, BOSS, PLANNER } from "../testing/testApp.js";

let app: INestApplication;
let agentAs: Awaited<ReturnType<typeof bootTestApp>>["agentAs"];
let pg: Awaited<ReturnType<typeof bootTestApp>>["pg"];

beforeEach(async () => {
  ({ app, agentAs, pg } = await bootTestApp());
});
afterEach(() => app.close());

const CIPHER = "abc_DEF-123";
const anon = () => request(app.getHttpServer());

describe("고객 링크", () => {
  it("설계사가 암호문을 올리면 48자 토큰을 받고, 고객은 로그인 없이 그 토큰으로 암호문을 받는다", async () => {
    const planner = await agentAs("web", PLANNER);
    const made = (
      await planner
        .post("/shares")
        .send({ cipher: CIPHER, expiresInDays: 7 })
        .expect(201)
    ).body;
    expect(made.token).toMatch(/^[A-Za-z0-9_-]{48}$/);
    expect(made.viewCount).toBe(0);

    const opened = await anon().get(`/public/shares/${made.token}`).expect(200);
    expect(opened.body).toEqual({ cipher: CIPHER, expiresAt: made.expiresAt });
    // 고객에게 가는 답은 암호문과 만료일뿐이다(G-4).
    expect(Object.keys(opened.body).sort()).toEqual(["cipher", "expiresAt"]);
  });

  it("토큰 원문은 저장하지 않고, 열 때마다 횟수와 처음·마지막 시각만 남긴다", async () => {
    const planner = await agentAs("web", PLANNER);
    const { token } = (
      await planner.post("/shares").send({ cipher: CIPHER, expiresInDays: 7 })
    ).body;
    await anon().get(`/public/shares/${token}`).expect(200);
    await anon().get(`/public/shares/${token}`).expect(200);

    const [row] = (await planner.get("/shares").expect(200)).body;
    expect(row).toMatchObject({ viewCount: 2, revokedAt: null });
    expect(row.firstViewedAt).toBeTruthy();
    expect(row.lastViewedAt >= row.firstViewedAt).toBe(true);
    expect(row).not.toHaveProperty("cipher");
    expect(row).not.toHaveProperty("token");

    const { rows } = await pg.query<Record<string, unknown>>(
      "select * from shares",
    );
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("폐기하면 암호문을 지우고 더는 열리지 않는다 — 없는 링크와 같은 답", async () => {
    const planner = await agentAs("web", PLANNER);
    const { id, token } = (
      await planner.post("/shares").send({ cipher: CIPHER, expiresInDays: 7 })
    ).body;
    await planner.delete(`/shares/${id}`).expect(204);
    const gone = await anon().get(`/public/shares/${token}`).expect(404);
    const never = await anon().get("/public/shares/nope").expect(404);
    expect(gone.body).toEqual(never.body);
    const { rows } = await pg.query<{ cipher: string }>(
      "select cipher from shares",
    );
    expect(rows[0]!.cipher).toBe("");
  });

  it("재발급하면 옛 주소는 막히고 새 주소로 같은 내용이 열린다", async () => {
    const planner = await agentAs("web", PLANNER);
    const { id, token } = (
      await planner.post("/shares").send({ cipher: CIPHER, expiresInDays: 7 })
    ).body;
    const next = (await planner.post(`/shares/${id}/token`).expect(201)).body
      .token;
    expect(next).not.toBe(token);
    await anon().get(`/public/shares/${token}`).expect(404);
    expect((await anon().get(`/public/shares/${next}`)).body.cipher).toBe(
      CIPHER,
    );
  });

  it("만료된 링크는 열리지 않는다", async () => {
    const planner = await agentAs("web", PLANNER);
    const { token } = (
      await planner.post("/shares").send({ cipher: CIPHER, expiresInDays: 1 })
    ).body;
    await pg.query(
      "update shares set expires_at = now() - interval '1 minute'",
    );
    await anon().get(`/public/shares/${token}`).expect(404);
  });

  it("남의 링크는 보이지 않고 폐기·재발급도 못 한다. 로그인 없이는 만들 수 없다", async () => {
    const planner = await agentAs("web", PLANNER);
    const { id } = (
      await planner.post("/shares").send({ cipher: CIPHER, expiresInDays: 7 })
    ).body;
    const other = await agentAs("web", BOSS);
    expect((await other.get("/shares")).body).toEqual([]);
    await other.delete(`/shares/${id}`).expect(404);
    await other.post(`/shares/${id}/token`).expect(404);
    await anon()
      .post("/shares")
      .send({ cipher: CIPHER, expiresInDays: 7 })
      .expect(401);
  });

  it("형식이 다른 요청은 거절한다", async () => {
    const planner = await agentAs("web", PLANNER);
    for (const body of [
      { cipher: "", expiresInDays: 7 },
      { cipher: "한글", expiresInDays: 7 },
      { cipher: CIPHER, expiresInDays: 0 },
      { cipher: CIPHER, expiresInDays: 365 },
    ]) {
      const res = await planner.post("/shares").send(body).expect(400);
      expect(res.body.code).toBe("VALIDATION_ERROR");
    }
  });
});
