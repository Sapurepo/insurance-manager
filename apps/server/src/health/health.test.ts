import "reflect-metadata";
import type { INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppModule } from "../app.module.js";
import { ENV } from "../config/env.js";
import { DB } from "../database/database.module.js";

async function bootWith(execute: () => Promise<unknown>) {
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(ENV)
    .useValue({ PORT: 0, DATABASE_URL: "postgres://test@localhost/test" })
    .overrideProvider(DB)
    .useValue({ execute, $client: { end: vi.fn() } })
    .compile();
  const app = moduleRef.createNestApplication();
  await app.init();
  return app;
}

describe("GET /health", () => {
  let app: INestApplication;
  afterEach(() => app?.close());

  it("DB 가 응답하면 200", async () => {
    app = await bootWith(() => Promise.resolve());
    await request(app.getHttpServer())
      .get("/health")
      .expect(200, { status: "ok", db: "up" });
  });

  it("DB 가 실패하면 503", async () => {
    app = await bootWith(() => Promise.reject(new Error("connection refused")));
    const res = await request(app.getHttpServer()).get("/health");
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ db: "down" });
  });
});
