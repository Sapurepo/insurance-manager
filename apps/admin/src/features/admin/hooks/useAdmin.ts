import { toast } from "@insurance/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { adminApi } from "../api";
import {
  adminKeys,
  settingsQueryOptions,
  subscribersQueryOptions,
} from "../queries";
import type { PaymentInput, Settings } from "../types";

export const useSubscribers = () => useQuery(subscribersQueryOptions());
export const useSettings = () => useQuery(settingsQueryOptions());

/** 구독자 목록을 바꾸는 작업들 — 성공하면 목록을 다시 받는다. */
function useSubscriberMutation<V>(fn: (v: V) => Promise<void>, done: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      toast.success(done);
      return queryClient.invalidateQueries({ queryKey: adminKeys.subscribers });
    },
  });
}

export const useAddPayment = () =>
  useSubscriberMutation(
    ({ id, input }: { id: string; input: PaymentInput }) =>
      adminApi.addPayment(id, input),
    "입금을 확인했어요.",
  );

export const useRevertPayment = () =>
  useSubscriberMutation(
    (paymentId: string) => adminApi.revertPayment(paymentId),
    "입금 확인을 되돌렸어요.",
  );

export const useSetBlocked = () =>
  useSubscriberMutation(
    ({ id, blocked }: { id: string; blocked: boolean }) =>
      adminApi.setBlocked(id, blocked),
    "이용 상태를 바꿨어요.",
  );

export function useSaveSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (s: Settings) => adminApi.saveSettings(s),
    onSuccess: () => {
      toast.success("설정을 저장했어요.");
      return queryClient.invalidateQueries({ queryKey: adminKeys.settings });
    },
  });
}
