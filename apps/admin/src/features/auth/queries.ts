import { queryOptions } from "@tanstack/react-query";

import { authApi } from "./api";

export const meQueryOptions = () =>
  queryOptions({ queryKey: ["auth", "me"] as const, queryFn: authApi.me });
