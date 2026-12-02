import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { ENV, type Env } from "../config/env.js";

export interface GoogleIdentity {
  sub: string;
  email: string;
  name: string | null;
}

export abstract class GoogleOAuth {
  abstract authUrl(p: {
    redirectUri: string;
    state: string;
    codeChallenge: string;
  }): string;
  abstract exchange(p: {
    code: string;
    redirectUri: string;
    codeVerifier: string;
  }): Promise<GoogleIdentity>;
}

const ISSUERS = new Set(["accounts.google.com", "https://accounts.google.com"]);

/**
 * 로그인은 openid·email·profile 만 요청한다. Drive 권한은 브라우저가 따로 받으며 서버는 갖지 않는다(BYOD).
 */
@Injectable()
export class GoogleOAuthClient extends GoogleOAuth {
  constructor(@Inject(ENV) private readonly env: Env) {
    super();
  }

  authUrl({
    redirectUri,
    state,
    codeChallenge,
  }: {
    redirectUri: string;
    state: string;
    codeChallenge: string;
  }) {
    const params = new URLSearchParams({
      client_id: this.env.GOOGLE_CLIENT_ID,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: "openid email profile",
      state,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      prompt: "select_account",
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
  }

  async exchange({
    code,
    redirectUri,
    codeVerifier,
  }: {
    code: string;
    redirectUri: string;
    codeVerifier: string;
  }) {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: this.env.GOOGLE_CLIENT_ID,
        client_secret: this.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
        code_verifier: codeVerifier,
      }),
    });
    if (!res.ok)
      throw new UnauthorizedException("구글 로그인 확인에 실패했어요.");
    const { id_token } = (await res.json()) as { id_token?: string };
    // 토큰 엔드포인트와 TLS 로 직접 받은 ID 토큰은 서명 대신 TLS 로 발급자를 신뢰할 수 있다(OIDC Core 3.1.3.7).
    // 그래도 대상·발급자·만료·이메일 확인은 직접 본다.
    const claims = JSON.parse(
      Buffer.from(id_token?.split(".")[1] ?? "", "base64url").toString() ||
        "{}",
    ) as {
      aud?: string;
      iss?: string;
      exp?: number;
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    const valid =
      claims.aud === this.env.GOOGLE_CLIENT_ID &&
      ISSUERS.has(claims.iss ?? "") &&
      (claims.exp ?? 0) * 1000 > Date.now() &&
      claims.email_verified === true &&
      !!claims.sub &&
      !!claims.email;
    if (!valid)
      throw new UnauthorizedException("구글 로그인 확인에 실패했어요.");
    return {
      sub: claims.sub!,
      email: claims.email!.toLowerCase(),
      name: claims.name ?? null,
    };
  }
}
