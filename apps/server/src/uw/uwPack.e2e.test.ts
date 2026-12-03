import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { bootTestApp, BOSS, PLANNER } from "../testing/testApp.js";

let app: INestApplication;
let agentAs: Awaited<ReturnType<typeof bootTestApp>>["agentAs"];

beforeEach(async () => {
  ({ app, agentAs } = await bootTestApp());
});
afterEach(() => app.close());

const pack = (month = "2026-12", count = 1) => ({
  schema: "uw-pack/1",
  month,
  title: `${month} 상품표`,
  products: Array.from({ length: count }, (_, i) => ({
    insurer: "가상손보",
    name: `가상 건강보험 ${i}`,
    uw: "간편 3.5.5",
  })),
});

describe("상품 자료팩", () => {
  it("판매자가 올리면 이용 중인 설계사가 최신 것을 받는다", async () => {
    const boss = await agentAs("admin", BOSS);
    expect((await boss.get("/admin/uw-pack").expect(200)).body).toEqual({});
    await boss.put("/admin/uw-pack").send(pack("2026-12")).expect(204);
    await boss.put("/admin/uw-pack").send(pack("2027-01", 2)).expect(204);

    expect((await boss.get("/admin/uw-pack")).body).toMatchObject({
      month: "2027-01",
      productCount: 2,
      uploadedBy: "boss@example.com",
    });

    const planner = await agentAs("web", PLANNER);
    const res = await planner.get("/uw-pack").expect(200);
    expect(res.body).toMatchObject({ schema: "uw-pack/1", month: "2027-01" });
    expect(res.body.products).toHaveLength(2);
  });

  it("로그인하지 않았거나 이용이 정지된 사람은 받을 수 없다", async () => {
    const boss = await agentAs("admin", BOSS);
    await boss.put("/admin/uw-pack").send(pack()).expect(204);
    await request(app.getHttpServer()).get("/uw-pack").expect(401);

    const planner = await agentAs("web", PLANNER);
    const { id } = (
      (await boss.get("/admin/subscribers")).body as {
        id: string;
        email: string;
      }[]
    ).find((s) => s.email === PLANNER.email)!;
    await boss.post(`/admin/subscribers/${id}/block`).expect(204);
    const blocked = await agentAs("web", PLANNER);
    const res = await blocked.get("/uw-pack").expect(403);
    expect(res.body.code).toBe("FORBIDDEN");
    void planner;
  });

  it("설계사는 올릴 수 없고, 형식이 다르면 거절한다", async () => {
    const planner = await agentAs("web", PLANNER);
    await planner.put("/admin/uw-pack").send(pack()).expect(403);
    const boss = await agentAs("admin", BOSS);
    const res = await boss
      .put("/admin/uw-pack")
      .send({ ...pack(), schema: "other" })
      .expect(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    await boss
      .put("/admin/uw-pack")
      .send({ ...pack(), products: [] })
      .expect(400);
  });

  it("올린 자료가 없으면 404, 큰 자료(100kb 초과)도 받는다", async () => {
    const planner = await agentAs("web", PLANNER);
    await planner.get("/uw-pack").expect(404);
    const boss = await agentAs("admin", BOSS);
    const big = pack("2026-12", 3000);
    expect(JSON.stringify(big).length).toBeGreaterThan(100_000);
    await boss.put("/admin/uw-pack").send(big).expect(204);
    expect((await planner.get("/uw-pack")).body.products).toHaveLength(3000);
  });
});
