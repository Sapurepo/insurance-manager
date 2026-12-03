import { resolveErrorKind } from "@insurance/api";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { authApi } from "../api";
import { meQueryOptions } from "../queries";

/**
 * 로그인한 설계사와 이용 상태. 세션이 끊겼으면(만료·정지·로그아웃) 쿠키를 지우고 로그인 화면으로 보낸다.
 * (쿠키만 남아 있으면 proxy.ts 가 통과시키므로 여기서 정리해야 되돌이 루프가 생기지 않는다.)
 */
export function useMe() {
  const router = useRouter();
  const query = useQuery(meQueryOptions());
  const unauthorized = resolveErrorKind(query.error) === "unauthorized";

  useEffect(() => {
    if (!unauthorized) return;
    void authApi
      .logout()
      .catch(() => undefined)
      .finally(() => router.replace("/login"));
  }, [unauthorized, router]);

  return query;
}
