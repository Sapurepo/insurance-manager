import { resolveErrorKind } from "@insurance/api";
import { type UwPack, uwPackSchema } from "@insurance/domain/uw";
import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/lib/apiClient";

/** 가입 가능 상품 자료팩 — 이용 중인 구독자만 서버에서 받는다. 없거나 받을 수 없으면 이유를 돌려준다. */
export function usePack() {
  const query = useQuery({
    queryKey: ["uw-pack"],
    queryFn: async (): Promise<UwPack> =>
      uwPackSchema.parse(await apiClient.get<unknown>("/uw-pack")),
    staleTime: 10 * 60 * 1000,
    retry: false,
  });
  const kind = query.error ? resolveErrorKind(query.error) : null;
  const reason =
    kind === "notFound"
      ? "아직 올라온 상품 자료가 없어요."
      : kind === "forbidden"
        ? "이용 기한이 지나 상품 자료를 받을 수 없어요."
        : kind
          ? "상품 자료를 불러오지 못했어요."
          : null;
  return { pack: query.data, loading: query.isLoading, reason };
}
