// MSW 가짜 서버의 in-memory 데이터. NEXT_PUBLIC_API_MOCKING=enabled 일 때만 쓰인다.
import type { Billing, Me } from "@/features/auth/types";

export const db = {
  me: {
    email: "planner@example.com",
    name: "가상 설계사",
    isAdmin: false,
    access: {
      status: "trial",
      trialEndsAt: new Date(Date.now() + 3 * 86_400_000).toISOString(),
      activeUntil: null,
      daysLeft: 3,
      canWrite: true,
    },
  } satisfies Me as Me,
  billing: {
    bankAccount: "가상은행 000-000-000000",
    contact: "카카오톡 채널",
    monthlyPrice: 30000,
  } satisfies Billing,
};
