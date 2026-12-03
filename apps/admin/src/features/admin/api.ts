import { apiClient } from "@/lib/apiClient";
import type { PaymentInput, Settings, Subscriber } from "./types";

export const adminApi = {
  subscribers: () => apiClient.get<Subscriber[]>("/admin/subscribers"),
  addPayment: (id: string, input: PaymentInput) =>
    apiClient.post<void>(`/admin/subscribers/${id}/payments`, input),
  revertPayment: (paymentId: string) =>
    apiClient.post<void>(`/admin/payments/${paymentId}/revert`),
  setBlocked: (id: string, blocked: boolean) =>
    apiClient.post<void>(
      `/admin/subscribers/${id}/${blocked ? "block" : "unblock"}`,
    ),
  settings: () => apiClient.get<Settings>("/admin/settings"),
  saveSettings: (s: Settings) => apiClient.put<void>("/admin/settings", s),
};
