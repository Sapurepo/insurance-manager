import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { and, asc, eq, gt } from "drizzle-orm";
import { randomToken, sha256 } from "../common/crypto.js";
import { ENV, type Env } from "../config/env.js";
import { DB, type Database } from "../database/database.module.js";
import { payments, sessions, settings, users } from "../database/schema.js";
import { activeUntilFrom, computeAccess } from "./access.js";
import type { GoogleIdentity } from "./google.js";

const DAY_MS = 86_400_000;
export type User = typeof users.$inferSelect;

@Injectable()
export class AccountsService {
  constructor(
    @Inject(DB) private readonly db: Database,
    @Inject(ENV) private readonly env: Env,
  ) {}

  isAdmin(email: string) {
    return this.env.ADMIN_EMAILS.includes(email.toLowerCase());
  }

  /** 첫 로그인이면 체험을 시작한다. 이미 있으면 이메일·이름만 갱신(체험 재시작 없음). */
  async upsertUser(id: GoogleIdentity): Promise<User> {
    const [user] = await this.db
      .insert(users)
      .values({
        googleSub: id.sub,
        email: id.email,
        name: id.name,
        trialEndsAt: new Date(Date.now() + this.env.TRIAL_DAYS * DAY_MS),
      })
      .onConflictDoUpdate({
        target: users.googleSub,
        set: { email: id.email, name: id.name },
      })
      .returning();
    return user!;
  }

  /** 원문 토큰은 쿠키로만 나가고 DB 에는 해시만 남긴다. */
  async createSession(userId: string) {
    const token = randomToken();
    const maxAgeMs = this.env.SESSION_DAYS * DAY_MS;
    await this.db.insert(sessions).values({
      idHash: sha256(token),
      userId,
      expiresAt: new Date(Date.now() + maxAgeMs),
    });
    return { token, maxAgeMs };
  }

  async findSessionUser(token: string): Promise<User | null> {
    const [row] = await this.db
      .select({ user: users })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.idHash, sha256(token)),
          gt(sessions.expiresAt, new Date()),
        ),
      );
    return row?.user ?? null;
  }

  async deleteSession(token: string) {
    await this.db.delete(sessions).where(eq(sessions.idHash, sha256(token)));
  }

  async accessOf(user: User) {
    const rows = await this.db
      .select()
      .from(payments)
      .where(eq(payments.userId, user.id));
    return computeAccess(
      user,
      activeUntilFrom(user.trialEndsAt, rows),
      new Date(),
    );
  }

  async listSubscribers() {
    const all = await this.db
      .select()
      .from(users)
      .orderBy(asc(users.createdAt));
    const allPayments = await this.db
      .select()
      .from(payments)
      .orderBy(asc(payments.confirmedAt));
    const now = new Date();
    return all.map((u) => {
      const mine = allPayments.filter((p) => p.userId === u.id);
      return {
        id: u.id,
        email: u.email,
        name: u.name,
        createdAt: u.createdAt.toISOString(),
        access: computeAccess(u, activeUntilFrom(u.trialEndsAt, mine), now),
        payments: mine.map((p) => ({
          id: p.id,
          depositorName: p.depositorName,
          amount: p.amount,
          days: p.days,
          confirmedAt: p.confirmedAt.toISOString(),
          confirmedBy: p.confirmedBy,
          revertedAt: p.revertedAt?.toISOString() ?? null,
        })),
      };
    });
  }

  private async requireUser(userId: string) {
    const [user] = await this.db
      .select()
      .from(users)
      .where(eq(users.id, userId));
    if (!user) throw new NotFoundException("구독자를 찾을 수 없어요.");
    return user;
  }

  async addPayment(
    userId: string,
    p: { depositorName: string; amount: number; days: number },
    confirmedBy: string,
  ) {
    await this.requireUser(userId);
    await this.db
      .insert(payments)
      .values({ ...p, userId, confirmedBy, confirmedAt: new Date() });
  }

  async revertPayment(paymentId: string) {
    const [row] = await this.db
      .update(payments)
      .set({ revertedAt: new Date() })
      .where(eq(payments.id, paymentId))
      .returning({ id: payments.id });
    if (!row) throw new NotFoundException("입금 기록을 찾을 수 없어요.");
  }

  /** 정지하면 세션도 끊어 즉시 반영한다. */
  async setBlocked(userId: string, blocked: boolean) {
    await this.requireUser(userId);
    await this.db
      .update(users)
      .set({ blockedAt: blocked ? new Date() : null })
      .where(eq(users.id, userId));
    if (blocked)
      await this.db.delete(sessions).where(eq(sessions.userId, userId));
  }

  async getSettings() {
    const [row] = await this.db
      .select()
      .from(settings)
      .where(eq(settings.id, 1));
    return {
      bankAccount: row?.bankAccount ?? "",
      contact: row?.contact ?? "",
      monthlyPrice: row?.monthlyPrice ?? 0,
    };
  }

  async putSettings(s: {
    bankAccount: string;
    contact: string;
    monthlyPrice: number;
  }) {
    await this.db
      .insert(settings)
      .values({ id: 1, ...s, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: settings.id,
        set: { ...s, updatedAt: new Date() },
      });
  }
}
