import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module.js";
import { UwPackController } from "./uwPack.controller.js";

@Module({ imports: [AccountsModule], controllers: [UwPackController] })
export class UwPackModule {}
