const DAY_MS = 86_400_000;

export type AccessStatus = "trial" | "active" | "expired" | "blocked";

export interface Access {
  status: AccessStatus;
  trialEndsAt: string;
  activeUntil: string | null;
  /** 지금 상태가 끝나기까지 남은 날(올림). 만료·정지는 0. */
  daysLeft: number;
  /** 만료·정지는 읽기 전용이다. 데이터는 지우지 않는다. */
  canWrite: boolean;
}

interface PaymentLike {
  confirmedAt: Date;
  days: number;
  revertedAt: Date | null;
}

/**
 * 되돌리지 않은 입금을 확인 순서대로 이어 붙여 이용 기한을 낸다.
 * 체험 중에 입금해도 남은 체험일을 잃지 않도록 체험 종료일 뒤부터 센다.
 */
export function activeUntilFrom(
  trialEndsAt: Date,
  payments: PaymentLike[],
): Date | null {
  let until: Date | null = null;
  const valid = payments
    .filter((p) => !p.revertedAt)
    .sort((a, b) => a.confirmedAt.getTime() - b.confirmedAt.getTime());
  for (const p of valid) {
    const floor = until ?? trialEndsAt;
    const start = Math.max(floor.getTime(), p.confirmedAt.getTime());
    until = new Date(start + p.days * DAY_MS);
  }
  return until;
}

export function computeAccess(
  user: { trialEndsAt: Date; blockedAt: Date | null },
  activeUntil: Date | null,
  now: Date,
): Access {
  const base = {
    trialEndsAt: user.trialEndsAt.toISOString(),
    activeUntil: activeUntil?.toISOString() ?? null,
  };
  const daysUntil = (end: Date) =>
    Math.ceil((end.getTime() - now.getTime()) / DAY_MS);

  if (user.blockedAt) {
    return { ...base, status: "blocked", daysLeft: 0, canWrite: false };
  }
  if (activeUntil && activeUntil > now) {
    return {
      ...base,
      status: "active",
      daysLeft: daysUntil(activeUntil),
      canWrite: true,
    };
  }
  if (user.trialEndsAt > now) {
    return {
      ...base,
      status: "trial",
      daysLeft: daysUntil(user.trialEndsAt),
      canWrite: true,
    };
  }
  return { ...base, status: "expired", daysLeft: 0, canWrite: false };
}
