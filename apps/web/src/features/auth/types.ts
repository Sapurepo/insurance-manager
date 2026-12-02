// 정본: apps/server/src/accounts/access.ts · auth.controller.ts (me, billing)
export type AccessStatus = "trial" | "active" | "expired" | "blocked";

export interface Access {
  status: AccessStatus;
  trialEndsAt: string;
  activeUntil: string | null;
  daysLeft: number;
  canWrite: boolean;
}

export interface Me {
  email: string;
  name: string | null;
  isAdmin: boolean;
  access: Access;
}

export interface Billing {
  bankAccount: string;
  contact: string;
  monthlyPrice: number;
}
