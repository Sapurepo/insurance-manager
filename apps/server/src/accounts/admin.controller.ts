import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import { AccountsService } from "./accounts.service.js";
import { AdminGuard, type AuthedRequest } from "./guards.js";

const paymentSchema = z.object({
  depositorName: z.string().trim().min(1).max(50),
  amount: z.number().int().min(0),
  days: z.number().int().min(1).max(366).default(30),
});

const settingsSchema = z.object({
  bankAccount: z.string().trim().max(200),
  contact: z.string().trim().max(200),
  monthlyPrice: z.number().int().min(0),
});

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new BadRequestException({
      code: "VALIDATION_ERROR",
      message: "입력한 내용을 다시 확인해주세요.",
      details: { fields: z.flattenError(result.error).fieldErrors },
    });
  }
  return result.data;
}

@Controller("admin")
@UseGuards(AdminGuard)
export class AdminController {
  constructor(private readonly accounts: AccountsService) {}

  @Get("subscribers")
  subscribers() {
    return this.accounts.listSubscribers();
  }

  @Post("subscribers/:id/payments")
  @HttpCode(204)
  addPayment(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: unknown,
    @Req() req: AuthedRequest,
  ) {
    return this.accounts.addPayment(
      id,
      parse(paymentSchema, body),
      req.user.email,
    );
  }

  @Post("payments/:id/revert")
  @HttpCode(204)
  revert(@Param("id", ParseUUIDPipe) id: string) {
    return this.accounts.revertPayment(id);
  }

  @Post("subscribers/:id/block")
  @HttpCode(204)
  block(@Param("id", ParseUUIDPipe) id: string) {
    return this.accounts.setBlocked(id, true);
  }

  @Post("subscribers/:id/unblock")
  @HttpCode(204)
  unblock(@Param("id", ParseUUIDPipe) id: string) {
    return this.accounts.setBlocked(id, false);
  }

  @Get("settings")
  settings() {
    return this.accounts.getSettings();
  }

  @Put("settings")
  @HttpCode(204)
  putSettings(@Body() body: unknown) {
    return this.accounts.putSettings(parse(settingsSchema, body));
  }
}
