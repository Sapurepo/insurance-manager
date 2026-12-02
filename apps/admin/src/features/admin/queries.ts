import { queryOptions } from "@tanstack/react-query";

import { adminApi } from "./api";

export const adminKeys = {
  subscribers: ["admin", "subscribers"] as const,
  settings: ["admin", "settings"] as const,
};

export const subscribersQueryOptions = () =>
  queryOptions({
    queryKey: adminKeys.subscribers,
    queryFn: adminApi.subscribers,
  });

export const settingsQueryOptions = () =>
  queryOptions({ queryKey: adminKeys.settings, queryFn: adminApi.settings });
