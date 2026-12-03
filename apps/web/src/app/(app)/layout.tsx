"use client";

import { BounceSidebar, Button, cn, NotificationBell } from "@insurance/ui";
import {
  CalendarCheck,
  ChartColumn,
  ClipboardCheck,
  FileText,
  Building2,
  LogOut,
  Users,
} from "lucide-react";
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
  { label: "오늘", Icon: CalendarCheck, href: "/" },
  { label: "고객", Icon: Users, href: "/customers" },
  { label: "계약", Icon: FileText, href: "/contracts" },
  { label: "실적", Icon: ChartColumn, href: "/performance" },
  { label: "고지의무", Icon: ClipboardCheck, href: "/disclosure" },
  { label: "보험사", Icon: Building2, href: "/insurers" },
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
  // 보험사 전산·정보 화면은 고객 장부가 필요 없어 드라이브 연결 없이 연다.
  const needsBook = !/^\/(insurers|settings)(\/|$)/.test(pathname);

  return (
    <div className="min-h-dvh bg-gray-50 pb-24 md:pb-0">
      <header className="sticky top-0 z-40 bg-white shadow-sm">
        <div className="page-gutter flex h-16 items-center gap-2 sm:gap-3">
          <Link
            href="/"
            className="text-h5 text-title mr-auto min-w-0 truncate"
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
          {/* 좁은 화면에서는 글자 대신 아이콘만 보여 헤더가 화면 밖으로 나가지 않게 한다. */}
          <Button
            variant="grayLine"
            size="md"
            className="shrink-0 px-0 max-sm:w-8"
            aria-label="로그아웃"
            onClick={() => logout.mutate()}
          >
            <LogOut aria-hidden className="sm:hidden" />
            <span className="hidden px-4 sm:inline">로그아웃</span>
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

      {/* 좁은 화면의 하단 탭 — 화면 폭을 6칸으로 똑같이 나눠 어떤 폭에서도 넘치지 않는다. */}
      <nav
        aria-label="주 메뉴"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] md:hidden"
      >
        <ul className="mx-auto grid max-w-md grid-cols-6">
          {NAV.map(({ label, href, Icon }, i) => (
            <li key={href}>
              <Link
                href={href}
                aria-current={i === active ? "page" : undefined}
                className={cn(
                  "text-caption1-m flex h-14 flex-col items-center justify-center gap-1 whitespace-nowrap",
                  i === active ? "text-primary" : "text-gray-600",
                )}
              >
                <Icon aria-hidden className="size-5" />
                {label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
