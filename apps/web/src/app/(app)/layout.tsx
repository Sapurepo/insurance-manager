"use client";

import {
  BounceSidebar,
  Button,
  cn,
  GooeyNav,
  NotificationBell,
} from "@insurance/ui";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

import { accessLabel, type AccessTone } from "@/features/auth/accessLabel";
import { useBilling } from "@/features/auth/hooks/useBilling";
import { useLogout } from "@/features/auth/hooks/useLogout";
import { useMe } from "@/features/auth/hooks/useMe";
import { BookGate, SaveStatus } from "@/features/book/components/bookGate";
import { todayKst } from "@insurance/domain/dates";
import { dueToday } from "@/features/book/dueToday";
import { useBookState } from "@/features/book/store";

const TONE: Record<AccessTone, string> = {
  info: "bg-primary-50 text-primary-700",
  warn: "bg-warning-50 text-warning-900",
  danger: "bg-danger-50 text-danger-600",
};

const NAV = [
  { label: "오늘", href: "/" },
  { label: "고객", href: "/customers" },
  { label: "계약", href: "/contracts" },
  { label: "실적", href: "/performance" },
  { label: "고지의무", href: "/disclosure" },
  { label: "정보", href: "/settings/about" },
];

/** 주소에 맞는 메뉴. 못 찾으면 "오늘". */
const navIndex = (pathname: string) =>
  Math.max(
    0,
    NAV.findIndex((n) => n.href !== "/" && pathname.startsWith(n.href)),
  );

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: me } = useMe();
  const logout = useLogout();
  const { book } = useBookState();
  const readOnly = me ? !me.access.canWrite : false;
  const { data: billing } = useBilling(readOnly);

  if (!me) {
    return <div className="text-b3-r text-disabled p-10">불러오는 중…</div>;
  }

  const badge = accessLabel(me.access);
  const dueCount = book ? dueToday(book, todayKst()).length : 0;
  const active = navIndex(pathname);
  const needsBook = NAV[active]!.href !== "/settings/about";

  return (
    <div className="min-h-dvh bg-gray-50 pb-24 md:pb-0">
      <header className="sticky top-0 z-40 bg-white shadow-sm">
        <div className="page-gutter flex h-16 items-center gap-3">
          <Link
            href="/"
            className="text-h5 text-title mr-auto whitespace-nowrap"
          >
            보험 고객 관리
          </Link>
          <span className="hidden sm:inline">
            <SaveStatus />
          </span>
          <span
            className={cn(
              "text-ele3-b rounded-sm px-2 py-0.5 whitespace-nowrap",
              TONE[badge.tone],
            )}
          >
            {badge.text}
          </span>
          <NotificationBell
            count={dueCount}
            size={32}
            label="오늘 연락할 고객"
            onClick={() => router.push("/")}
          />
          <span className="text-b4-m text-body hidden lg:inline">
            {me.name ?? me.email}
          </span>
          <Button variant="grayLine" size="md" onClick={() => logout.mutate()}>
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

      <div className="page-gutter flex gap-10 py-8">
        <aside className="hidden w-40 shrink-0 md:block">
          <div className="sticky top-24">
            <BounceSidebar items={NAV} value={active} aria-label="주 메뉴" />
          </div>
        </aside>
        <main className="min-w-0 flex-1">
          {needsBook ? <BookGate me={me}>{children}</BookGate> : children}
        </main>
      </div>

      <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center md:hidden">
        <GooeyNav
          items={NAV}
          value={active}
          size="sm" // 메뉴 6개가 390px 폭에 들어가는 크기
          aria-label="주 메뉴"
          className="shadow-md"
        />
      </div>
    </div>
  );
}
