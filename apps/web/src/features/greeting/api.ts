import { apiClient } from "@/lib/apiClient";
import type { Greeting } from "./types";

// 백엔드 HTTP 호출(raw fetch). queries/hooks가 이걸 감싼다.
export const greetingApi = {
  get: () => apiClient.get<Greeting>("/greeting"),
};
