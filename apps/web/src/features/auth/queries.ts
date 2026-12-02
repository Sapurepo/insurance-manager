import { queryOptions } from "@tanstack/react-query";

import { authApi } from "./api";

export const authKeys = {
  me: ["auth", "me"] as const,
  billing: ["auth", "billing"] as const,
};

export const meQueryOptions = () =>
  queryOptions({ queryKey: authKeys.me, queryFn: authApi.me });

export const billingQueryOptions = () =>
  queryOptions({ queryKey: authKeys.billing, queryFn: authApi.billing });
