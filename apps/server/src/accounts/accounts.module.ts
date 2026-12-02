import { Module } from "@nestjs/common";
import { AccountsService } from "./accounts.service.js";
import { AdminController } from "./admin.controller.js";
import { AuthController } from "./auth.controller.js";
import { GoogleOAuth, GoogleOAuthClient } from "./google.js";

@Module({
  controllers: [AuthController, AdminController],
  providers: [
    AccountsService,
    { provide: GoogleOAuth, useClass: GoogleOAuthClient },
  ],
  // 다른 모듈의 가드(SessionGuard·AdminGuard)가 쓴다.
  exports: [AccountsService],
})
export class AccountsModule {}
