import { queryOptions } from "@tanstack/react-query";

import { greetingApi } from "./api";

export const greetingKeys = {
  all: ["greeting"] as const,
};

export const greetingQueryOptions = () =>
  queryOptions({
    queryKey: greetingKeys.all,
    queryFn: () => greetingApi.get(),
  });
