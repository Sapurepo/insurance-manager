import { Module } from "@nestjs/common";
import { APP_FILTER } from "@nestjs/core";
import { AccountsModule } from "./accounts/accounts.module.js";
import { HttpExceptionFilter } from "./common/httpExceptionFilter.js";
import { ConfigModule } from "./config/config.module.js";
import { DatabaseModule } from "./database/database.module.js";
import { HealthController } from "./health/health.controller.js";

@Module({
  imports: [ConfigModule, DatabaseModule, AccountsModule],
  controllers: [HealthController],
  providers: [{ provide: APP_FILTER, useClass: HttpExceptionFilter }],
})
export class AppModule {}
