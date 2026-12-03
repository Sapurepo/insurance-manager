import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { ShareController } from "./share.controller.js";

@Module({ imports: [AccountsModule], controllers: [ShareController] })
export class ShareModule {}
