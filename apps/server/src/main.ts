import "reflect-metadata";
import { existsSync } from "node:fs";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module.js";
import { ENV, type Env } from "./config/env.js";
import { configureApp } from "./configureApp.js";

// 로컬 개발에서만 .env 를 읽는다. Cloud Run 은 환경 변수를 직접 주입한다.
if (existsSync(".env")) process.loadEnvFile();

const app = configureApp(
  await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  }),
);
await app.listen(app.get<Env>(ENV).PORT);
