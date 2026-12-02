"use client";

import { Button, cn } from "@insurance/ui";
import Link from "next/link";

import { accessLabel, type AccessTone } from "@/features/auth/accessLabel";
import { useBilling } from "@/features/auth/hooks/useBilling";
import { useLogout } from "@/features/auth/hooks/useLogout";
import { useMe } from "@/features/auth/hooks/useMe";

const TONE: Record<AccessTone, string> = {
  info: "bg-primary-50 text-primary-700",
  warn: "bg-warning-50 text-warning-900",
  danger: "bg-danger-50 text-danger-600",
};

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { data: me } = useMe();
  const logout = useLogout();
  const readOnly = me ? !me.access.canWrite : false;
  const { data: billing } = useBilling(readOnly);

  if (!me) {
    return <div className="text-b3-r text-disabled p-10">불러오는 중…</div>;
  }

  const badge = accessLabel(me.access);

  return (
    <div className="min-h-dvh bg-gray-50">
      <header className="bg-white shadow-sm">
        <div className="page-gutter flex h-16 items-center gap-3">
          <Link href="/" className="text-h5 text-title mr-auto">
            보험 고객 관리
          </Link>
          <span
            className={cn(
              "text-ele3-b rounded-sm px-2 py-0.5",
              TONE[badge.tone],
            )}
          >
            {badge.text}
          </span>
          <span className="text-b4-m text-body hidden sm:inline">
            {me.name ?? me.email}
          </span>
          <Link
            href="/settings/about"
            className="text-b4-m text-body hover:text-title"
          >
            정보
          </Link>
          <Button variant="grayLine" size="sm" onClick={() => logout.mutate()}>
            로그아웃
          </Button>
        </div>
      </header>

      {readOnly ? (
        <div role="status" className="border-danger-100 bg-danger-50 border-b">
          <div className="page-gutter text-b4-m text-danger-700 flex flex-col gap-1 py-3">
            <p>
              {me.access.status === "blocked"
                ? "이용이 정지되어 읽기만 할 수 있어요. 데이터는 그대로 있어요."
                : "이용 기한이 끝나 읽기만 할 수 있어요. 데이터는 그대로 있고, 입금이 확인되면 바로 다시 쓸 수 있어요."}
            </p>
            {billing && (billing.bankAccount || billing.contact) ? (
              <p className="text-b4-r text-body">
                {billing.bankAccount
                  ? `입금 계좌 ${billing.bankAccount}`
                  : null}
                {billing.monthlyPrice
                  ? ` · 월 ${billing.monthlyPrice.toLocaleString("ko-KR")}원`
                  : null}
                {billing.contact ? ` · 문의 ${billing.contact}` : null}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      <main className="page-gutter py-10">{children}</main>
    </div>
  );
}
