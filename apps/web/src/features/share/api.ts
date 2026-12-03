import { useQuery } from "@tanstack/react-query";

import { apiClient } from "@/lib/apiClient";

/** 서버가 아는 것: 만료·폐기·열람 횟수뿐. 누구의 링크인지는 장부(드라이브)에만 있다. */
export interface ShareMeta {
  id: string;
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  viewCount: number;
  firstViewedAt: string | null;
  lastViewedAt: string | null;
}

export const SHARES_KEY = ["shares"];

export const useShares = () =>
  useQuery({
    queryKey: SHARES_KEY,
    queryFn: () => apiClient.get<ShareMeta[]>("/shares"),
    staleTime: 60_000,
  });

export const createShare = (cipher: string, expiresInDays: number) =>
  apiClient.post<ShareMeta & { token: string }>("/shares", {
    cipher,
    expiresInDays,
  });

export const reissueShare = (id: string) =>
  apiClient.post<{ token: string }>(`/shares/${id}/token`);

export const revokeShare = (id: string) =>
  apiClient.delete<void>(`/shares/${id}`);
