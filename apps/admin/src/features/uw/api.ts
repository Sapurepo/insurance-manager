import type { UwPack } from "@insurance/domain/uw";

import { apiClient } from "@/lib/apiClient";

export interface PackMeta {
  month: string;
  title: string;
  productCount: number;
  uploadedBy: string;
  uploadedAt: string;
}

export const uwApi = {
  /** 올린 자료가 없으면 빈 응답이 온다. */
  meta: async () => {
    const meta = await apiClient.get<Partial<PackMeta> | null>(
      "/admin/uw-pack",
    );
    return meta?.month ? (meta as PackMeta) : null;
  },
  upload: (pack: UwPack) => apiClient.put<void>("/admin/uw-pack", pack),
};
