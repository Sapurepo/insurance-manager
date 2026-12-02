import type { CookieOptions, Request } from "express";

export function readCookie(req: Request, name: string): string | undefined {
  for (const part of (req.headers.cookie ?? "").split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) {
      return decodeURIComponent(part.slice(i + 1).trim());
    }
  }
  return undefined;
}

/** 도메인을 지정하지 않으므로 BFF 를 거치면 앱 주소의 first-party 쿠키가 된다. */
export const cookieOptions = (
  secure: boolean,
  maxAgeMs: number,
): CookieOptions => ({
  httpOnly: true,
  sameSite: "lax",
  secure,
  path: "/",
  maxAge: maxAgeMs,
});
