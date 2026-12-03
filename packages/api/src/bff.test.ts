import { afterEach, describe, expect, it, vi } from "vitest";

import { createBffHandler } from "./bff";

const forward = createBffHandler("http://backend.test");
const params = (path: string[]) => ({ params: Promise.resolve({ path }) });

afterEach(() => vi.unstubAllGlobals());

describe("createBffHandler", () => {
  it("경로·쿼리·쿠키·본문을 백엔드로 넘기고, 리다이렉트는 따라가지 않는다", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);

    await forward(
      new Request("http://web.test/api/admin/settings?x=1", {
        method: "PUT",
        headers: {
          cookie: "sid=abc",
          "content-type": "application/json",
          "x-evil": "1",
        },
        body: JSON.stringify({ a: 1 }),
      }),
      params(["admin", "settings"]),
    );

    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("http://backend.test/admin/settings?x=1");
    expect(init.redirect).toBe("manual");
    expect(Object.fromEntries(init.headers)).toEqual({
      cookie: "sid=abc",
      "content-type": "application/json",
    });
    expect(new TextDecoder().decode(init.body)).toBe('{"a":1}');
  });

  it("경로 조각은 인코딩해서 다른 경로로 새지 않게 한다", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);
    await forward(
      new Request("http://web.test/api/x"),
      params(["a/../b", "c"]),
    );
    expect(fetchMock.mock.calls[0]![0]).toBe(
      "http://backend.test/a%2F..%2Fb/c",
    );
  });

  it("쿠키는 여러 개 그대로, 압축·길이 헤더는 빼고 상태·Location 은 유지", async () => {
    const headers = new Headers({
      location: "https://accounts.google.com/x",
      "content-encoding": "gzip",
      "content-length": "10",
    });
    headers.append("set-cookie", "a=1; HttpOnly");
    headers.append("set-cookie", "b=2; HttpOnly");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 302, headers })),
    );

    const res = await forward(
      new Request("http://web.test/api/auth/google/start"),
      params(["auth"]),
    );
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("https://accounts.google.com/x");
    expect(res.headers.getSetCookie()).toEqual([
      "a=1; HttpOnly",
      "b=2; HttpOnly",
    ]);
    expect(res.headers.has("content-encoding")).toBe(false);
    expect(res.headers.has("content-length")).toBe(false);
  });
});
