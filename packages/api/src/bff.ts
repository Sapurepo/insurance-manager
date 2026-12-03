// BFF 프록시: 브라우저 → 같은 출처 /api/* → 백엔드. 백엔드의 httpOnly 쿠키가 앱 주소의 first-party 쿠키가 된다.
// Next route handler(app/api/[...path]/route.ts)에서 그대로 내보내 쓴다. 표준 Request/Response 만 써서 Next 에 의존하지 않는다.

const FORWARD_REQUEST = ["cookie", "content-type", "accept"];
// fetch 가 본문을 풀어서 주므로 길이·압축 헤더는 다시 보내면 안 된다. set-cookie 는 여러 개라 따로 옮긴다.
const DROP_RESPONSE = new Set([
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
  "set-cookie",
]);

export function createBffHandler(apiUrl: string) {
  return async function forward(
    req: Request,
    { params }: { params: Promise<{ path: string[] }> },
  ): Promise<Response> {
    const { path } = await params;
    const target = `${apiUrl}/${path.map(encodeURIComponent).join("/")}${new URL(req.url).search}`;

    const headers = new Headers();
    for (const name of FORWARD_REQUEST) {
      const value = req.headers.get(name);
      if (value) headers.set(name, value);
    }

    const res = await fetch(target, {
      method: req.method,
      headers,
      body: ["GET", "HEAD"].includes(req.method)
        ? undefined
        : await req.arrayBuffer(),
      // 로그인 리다이렉트(구글·앱 복귀)는 브라우저가 따라가야 한다.
      redirect: "manual",
      cache: "no-store",
    });

    const out = new Headers();
    res.headers.forEach((value, key) => {
      if (!DROP_RESPONSE.has(key)) out.set(key, value);
    });
    for (const cookie of res.headers.getSetCookie()) {
      out.append("set-cookie", cookie);
    }
    return new Response(res.body, { status: res.status, headers: out });
  };
}
