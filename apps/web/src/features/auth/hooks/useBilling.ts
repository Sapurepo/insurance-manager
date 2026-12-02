import { useQuery } from "@tanstack/react-query";

import { billingQueryOptions } from "../queries";

export function useBilling(enabled: boolean) {
  return useQuery({ ...billingQueryOptions(), enabled });
}
