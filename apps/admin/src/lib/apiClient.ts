import { createApiClient } from "@insurance/api";

// 브라우저는 같은 출처의 BFF(/api)만 부른다.
export const apiClient = createApiClient({ baseUrl: "/api" });
