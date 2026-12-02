import {
  BadRequestException,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { cookieOptions, readCookie } from "../common/cookies.js";
import { randomToken, sha256 } from "../common/crypto.js";
import { ENV, type Env } from "../config/env.js";
import { AccountsService } from "./accounts.service.js";
import { GoogleOAuth } from "./google.js";
import { type AuthedRequest, SESSION_COOKIE, SessionGuard } from "./guards.js";

const OAUTH_COOKIE = "oauth";
const OAUTH_TTL_MS = 10 * 60 * 1000;
type App = "web" | "admin";

@Controller()
export class AuthController {
  constructor(
    @Inject(ENV) private readonly env: Env,
    private readonly accounts: AccountsService,
    private readonly google: GoogleOAuth,
  ) {}

  /** 돌아갈 주소는 요청 값이 아니라 정해진 두 앱 중 하나로만 고른다(오픈 리다이렉트 방지). */
  private origin(app: App) {
    return app === "admin" ? this.env.ADMIN_ORIGIN : this.env.WEB_ORIGIN;
  }

  private redirectUri(app: App) {
    return `${this.origin(app)}/api/auth/google/callback`;
  }

  @Get("auth/google/start")
  start(@Query("app") app: string, @Res() res: Response) {
    if (app !== "web" && app !== "admin")
      throw new BadRequestException("app 값이 올바르지 않아요.");
    const state = randomToken();
    const verifier = randomToken();
    res.cookie(
      OAUTH_COOKIE,
      `${app}.${state}.${verifier}`,
      cookieOptions(this.env.COOKIE_SECURE, OAUTH_TTL_MS),
    );
    res.redirect(
      this.google.authUrl({
        redirectUri: this.redirectUri(app),
        state,
        codeChallenge: sha256(verifier),
      }),
    );
  }

  @Get("auth/google/callback")
  async callback(@Req() req: Request, @Res() res: Response) {
    const [app, state, verifier] = (readCookie(req, OAUTH_COOKIE) ?? "").split(
      ".",
    );
    res.clearCookie(OAUTH_COOKIE, { path: "/" });
    if ((app !== "web" && app !== "admin") || !state || !verifier) {
      throw new BadRequestException("로그인을 처음부터 다시 시도해 주세요.");
    }
    const fail = (error: string) =>
      res.redirect(`${this.origin(app)}/login?error=${error}`);
    const { code, state: returned } = req.query as Record<
      string,
      string | undefined
    >;
    if (!code || returned !== state) return fail("denied");

    const identity = await this.google.exchange({
      code,
      redirectUri: this.redirectUri(app),
      codeVerifier: verifier,
    });
    if (app === "admin" && !this.accounts.isAdmin(identity.email))
      return fail("forbidden");

    const user = await this.accounts.upsertUser(identity);
    const { token, maxAgeMs } = await this.accounts.createSession(user.id);
    res.cookie(
      SESSION_COOKIE,
      token,
      cookieOptions(this.env.COOKIE_SECURE, maxAgeMs),
    );
    res.redirect(`${this.origin(app)}/`);
  }

  @Post("auth/logout")
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) await this.accounts.deleteSession(token);
    res.clearCookie(SESSION_COOKIE, { path: "/" });
  }

  @Get("me")
  @UseGuards(SessionGuard)
  async me(@Req() req: AuthedRequest) {
    const { user } = req;
    return {
      email: user.email,
      name: user.name,
      isAdmin: this.accounts.isAdmin(user.email),
      access: await this.accounts.accessOf(user),
    };
  }

  /** 만료 안내에 쓰는 입금 계좌·문의처·월 금액. */
  @Get("billing")
  @UseGuards(SessionGuard)
  billing() {
    return this.accounts.getSettings();
  }
}
