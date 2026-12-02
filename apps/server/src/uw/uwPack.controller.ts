import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Put,
  Req,
  UseGuards,
} from "@nestjs/common";
import { desc } from "drizzle-orm";
import { z } from "zod";
import { AccountsService } from "../accounts/accounts.service.js";
import {
  AdminGuard,
  type AuthedRequest,
  SessionGuard,
} from "../accounts/guards.js";
import { DB, type Database } from "../database/database.module.js";
import { uwPacks } from "../database/schema.js";

// 서버는 봉투만 확인한다. 상품 한 줄 한 줄의 검사는 판매자 앱이 올리기 전에 한다(packages/domain).
const envelope = z.object({
  schema: z.literal("uw-pack/1"),
  month: z.string().regex(/^\d{4}-\d{2}$/),
  title: z.string().default(""),
  products: z.array(z.unknown()).min(1),
});

/**
 * 가입 가능 상품 자료팩 — 보험사 인수 기준을 정리한 판매자 자료라 공개 주소에 두지 않고,
 * 로그인한 이용 중(체험·정식) 구독자에게만 준다.
 */
@Controller()
export class UwPackController {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly accounts: AccountsService,
  ) {}

  private latest() {
    return this.db.select().from(uwPacks).orderBy(desc(uwPacks.id)).limit(1);
  }

  @Get("uw-pack")
  @UseGuards(SessionGuard)
  async get(@Req() req: AuthedRequest) {
    const access = await this.accounts.accessOf(req.user);
    if (!access.canWrite) {
      throw new ForbiddenException(
        "이용 기한이 지나 상품 자료를 받을 수 없어요.",
      );
    }
    const [row] = await this.latest();
    if (!row) throw new NotFoundException("아직 올라온 상품 자료가 없어요.");
    return row.body;
  }

  @Get("admin/uw-pack")
  @UseGuards(AdminGuard)
  async meta() {
    const [row] = await this.latest();
    if (!row) return null;
    return {
      month: row.month,
      title: row.title,
      productCount: row.productCount,
      uploadedBy: row.uploadedBy,
      uploadedAt: row.uploadedAt.toISOString(),
    };
  }

  @Put("admin/uw-pack")
  @UseGuards(AdminGuard)
  @HttpCode(204)
  async put(@Body() body: unknown, @Req() req: AuthedRequest) {
    const parsed = envelope.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "상품 자료 형식(uw-pack/1)이 아니에요.",
      });
    }
    await this.db.insert(uwPacks).values({
      month: parsed.data.month,
      title: parsed.data.title,
      productCount: parsed.data.products.length,
      body,
      uploadedBy: req.user.email,
      uploadedAt: new Date(),
    });
  }
}
