import { randomBytes } from "node:crypto";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Param,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import { and, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { AccountsService } from "../accounts/accounts.service.js";
import { type AuthedRequest, SessionGuard } from "../accounts/guards.js";
import { sha256 } from "../common/crypto.js";
import { DB, type Database } from "../database/database.module.js";
import { shares } from "../database/schema.js";

const createBody = z.object({
  // 고객용 스냅샷은 몇 kB 다. 넉넉히 잡고 그 이상은 받지 않는다.
  cipher: z
    .string()
    .min(1)
    .max(400_000)
    .regex(/^[A-Za-z0-9_-]+$/),
  expiresInDays: z.number().int().min(1).max(90),
});

/** 링크 토큰 — 48자 난수(G-4). */
const newToken = () => randomBytes(36).toString("base64url");

const GONE = "링크가 만료됐거나 없어요. 담당 설계사에게 다시 요청해 주세요.";

type Row = typeof shares.$inferSelect;
const meta = (r: Row) => ({
  id: r.id,
  createdAt: r.createdAt.toISOString(),
  expiresAt: r.expiresAt.toISOString(),
  revokedAt: r.revokedAt?.toISOString() ?? null,
  viewCount: r.viewCount,
  firstViewedAt: r.firstViewedAt?.toISOString() ?? null,
  lastViewedAt: r.lastViewedAt?.toISOString() ?? null,
});

/**
 * 고객 링크 — 서버는 읽을 수 없는 암호문과 만료·폐기·열람 횟수만 다룬다.
 * 누가 열었는지(IP 등)는 남기지 않는다.
 */
@Controller()
export class ShareController {
  constructor(
    @Inject(DB) private readonly db: Database,
    private readonly accounts: AccountsService,
  ) {}

  private async own(req: AuthedRequest, id: string) {
    if (!z.uuid().safeParse(id).success) throw new NotFoundException();
    const [row] = await this.db
      .select()
      .from(shares)
      .where(and(eq(shares.id, id), eq(shares.userId, req.user.id)));
    if (!row) throw new NotFoundException("링크를 찾지 못했어요.");
    return row;
  }

  @Post("shares")
  @UseGuards(SessionGuard)
  async create(@Body() body: unknown, @Req() req: AuthedRequest) {
    if (!(await this.accounts.accessOf(req.user)).canWrite) {
      throw new ForbiddenException("이용 기한이 지나 링크를 만들 수 없어요.");
    }
    const parsed = createBody.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        code: "VALIDATION_ERROR",
        message: "링크에 담을 내용의 형식이 올바르지 않아요.",
      });
    }
    const token = newToken();
    const [row] = await this.db
      .insert(shares)
      .values({
        userId: req.user.id,
        tokenHash: sha256(token),
        cipher: parsed.data.cipher,
        expiresAt: new Date(
          Date.now() + parsed.data.expiresInDays * 86_400_000,
        ),
      })
      .returning();
    return { ...meta(row!), token };
  }

  @Get("shares")
  @UseGuards(SessionGuard)
  async list(@Req() req: AuthedRequest) {
    const rows = await this.db
      .select()
      .from(shares)
      .where(eq(shares.userId, req.user.id))
      .orderBy(desc(shares.createdAt));
    return rows.map(meta);
  }

  /** 재발급 — 내용은 그대로 두고 주소만 바꾼다. 옛 주소는 바로 못 쓴다. */
  @Post("shares/:id/token")
  @UseGuards(SessionGuard)
  async reissue(@Param("id") id: string, @Req() req: AuthedRequest) {
    const row = await this.own(req, id);
    if (row.revokedAt) throw new NotFoundException("이미 폐기한 링크예요.");
    const token = newToken();
    await this.db
      .update(shares)
      .set({ tokenHash: sha256(token) })
      .where(eq(shares.id, row.id));
    return { token };
  }

  /** 폐기 — 암호문도 지운다. */
  @Delete("shares/:id")
  @UseGuards(SessionGuard)
  @HttpCode(204)
  async revoke(@Param("id") id: string, @Req() req: AuthedRequest) {
    const row = await this.own(req, id);
    await this.db
      .update(shares)
      .set({ revokedAt: row.revokedAt ?? new Date(), cipher: "" })
      .where(eq(shares.id, row.id));
  }

  /** 고객이 여는 주소 — 로그인 없이. 없는·폐기된·만료된 링크는 구분하지 않고 같은 답을 준다. */
  @Get("public/shares/:token")
  async open(@Param("token") token: string) {
    const now = new Date();
    const [row] = await this.db
      .update(shares)
      .set({
        viewCount: sql`${shares.viewCount} + 1`,
        firstViewedAt: sql`coalesce(${shares.firstViewedAt}, ${now})`,
        lastViewedAt: now,
      })
      .where(
        and(
          eq(shares.tokenHash, sha256(token)),
          sql`${shares.revokedAt} is null`,
          sql`${shares.expiresAt} > ${now}`,
        ),
      )
      .returning();
    if (!row) throw new NotFoundException(GONE);
    return { cipher: row.cipher, expiresAt: row.expiresAt.toISOString() };
  }
}
