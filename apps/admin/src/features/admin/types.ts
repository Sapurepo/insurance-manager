// 정본: apps/server/src/accounts (access.ts · accounts.service.ts listSubscribers · auth.controller.ts me)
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

export interface Payment {
  id: string;
  depositorName: string;
  amount: number;
  days: number;
  confirmedAt: string;
  confirmedBy: string;
  revertedAt: string | null;
}

export interface Subscriber {
  id: string;
  email: string;
  name: string | null;
  createdAt: string;
  access: Access;
  payments: Payment[];
}

export interface PaymentInput {
  depositorName: string;
  amount: number;
  days: number;
}

export interface Settings {
  bankAccount: string;
  contact: string;
  monthlyPrice: number;
}
