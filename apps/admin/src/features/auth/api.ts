import { apiClient } from "@/lib/apiClient";
import type { Me } from "@/features/admin/types";

export const authApi = {
  me: () => apiClient.get<Me>("/me"),
  logout: () => apiClient.post<void>("/auth/logout"),
};

export const GOOGLE_LOGIN_URL = "/api/auth/google/start?app=admin";
