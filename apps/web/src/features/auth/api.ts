import { apiClient } from "@/lib/apiClient";
import type { Billing, Me } from "./types";

export const authApi = {
  me: () => apiClient.get<Me>("/me"),
  billing: () => apiClient.get<Billing>("/billing"),
  logout: () => apiClient.post<void>("/auth/logout"),
};

/** 구글 로그인 시작 주소(BFF → 백엔드 → 구글). */
export const GOOGLE_LOGIN_URL = "/api/auth/google/start?app=web";
