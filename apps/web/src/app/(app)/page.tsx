"use client";

import { AnimatedCounter } from "@insurance/ui";

import { useMe } from "@/features/auth/hooks/useMe";
import { premiumOf } from "@/features/book/analysis";
import { DueList } from "@/features/book/components/dueList";
import { MonthCalendar } from "@/features/book/components/monthCalendar";
import { useBook } from "@/features/book/useBook";
import { SentLinks } from "@/features/share/components/sentLinks";

function Stat({
  label,
  value,
  suffix,
}: {
  label: string;
  value: number;
  suffix: string;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-2xl bg-white p-5 shadow-xs">
      <span className="text-b4-m text-gray-600">{label}</span>
      <AnimatedCounter
        value={value}
        suffix={suffix}
        className="text-h3 text-title"
      />
    </div>
  );
}

export default function DashboardPage() {
  const { data: me } = useMe();
  const book = useBook();
  const active = Object.values(book.contracts).filter(
    (c) => c.status === "유지",
  );

  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat
          label="고객"
          value={Object.keys(book.customers).length}
          suffix="명"
        />
        <Stat label="유지 중인 계약" value={active.length} suffix="건" />
        <Stat label="월 보험료 합계" value={premiumOf(active)} suffix="원" />
      </div>
      <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-xs">
        <h2 className="text-h4 text-title">오늘 연락할 고객</h2>
        <DueList planner={me?.name ?? "담당 설계사"} />
      </section>
      <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-xs">
        <h2 className="text-h4 text-title">보낸 링크</h2>
        <SentLinks />
      </section>
      <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-xs">
        <h2 className="text-h4 text-title">달력과 할 일</h2>
        <MonthCalendar />
      </section>
    </div>
  );
}
