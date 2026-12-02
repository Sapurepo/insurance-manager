import { useQuery } from "@tanstack/react-query";

import { greetingQueryOptions } from "../queries";

export function useGreeting() {
  return useQuery(greetingQueryOptions());
}
