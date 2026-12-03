import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request } from "express";
import { readCookie } from "../common/cookies.js";
import { AccountsService, type User } from "./accounts.service.js";

export const SESSION_COOKIE = "sid";
export type AuthedRequest = Request & { user: User };

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(protected readonly accounts: AccountsService) {}

  async canActivate(ctx: ExecutionContext) {
    const req = ctx.switchToHttp().getRequest<AuthedRequest>();
    const token = readCookie(req, SESSION_COOKIE);
    const user = token ? await this.accounts.findSessionUser(token) : null;
    if (!user) throw new UnauthorizedException("로그인이 필요해요.");
    req.user = user;
    return true;
  }
}

/** 판매자만 — ADMIN_EMAILS 에 있는 구글 계정. 매 요청마다 다시 본다. */
@Injectable()
export class AdminGuard extends SessionGuard {
  override async canActivate(ctx: ExecutionContext) {
    await super.canActivate(ctx);
    const { user } = ctx.switchToHttp().getRequest<AuthedRequest>();
    if (!this.accounts.isAdmin(user.email))
      throw new ForbiddenException("판매자만 쓸 수 있어요.");
    return true;
  }
}
