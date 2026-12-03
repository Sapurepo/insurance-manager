import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";

import { forgetDriveToken } from "@/features/book/driveTokenCache";
import { authApi } from "../api";

export function useLogout() {
  const router = useRouter();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: authApi.logout,
    onSuccess: () => {
      forgetDriveToken();
      queryClient.clear();
      router.replace("/login");
    },
  });
}
