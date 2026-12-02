import { NextResponse, type NextRequest } from "next/server";

// 세션 쿠키가 없으면 로그인 화면으로. 쿠키가 유효한지는 백엔드(/me)가 판정한다.
export function proxy(req: NextRequest) {
  if (!req.cookies.has("sid") && req.nextUrl.pathname !== "/login") {
    return NextResponse.redirect(new URL("/login", req.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
