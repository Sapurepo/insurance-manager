import { cn } from "@insurance/ui";

import { formatWon } from "@/features/book/analysis";
import { LEGAL_NOTICES } from "../notice";
import type { ShareSnapshot } from "../snapshot";

const TH =
  "text-caption1-m px-2 py-2 text-left whitespace-nowrap text-gray-600";
const TD = "text-b4-r text-body px-2 py-2";

const Card = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <section className="flex break-inside-avoid flex-col gap-3 rounded-2xl bg-white p-5 shadow-xs print:shadow-none">
    <h2 className="text-h5 text-title">{title}</h2>
    {children}
  </section>
);

/** 고객이 보는 화면. 보내기 전 미리보기와 같은 컴포넌트를 쓴다 — 보이는 그대로 나간다. */
export function ShareView({ snapshot: s }: { snapshot: ShareSnapshot }) {
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="text-h3 text-title">{s.customerName} 님 보장 안내</h1>
        <p className="text-b4-r text-gray-600">
          {s.createdAt} 기준 · 담당 {s.planner.name}
        </p>
      </header>

      <Card title="보장 합계 — 유지 중인 계약">
        {s.totals.length === 0 ? (
          <p className="text-b4-r text-disabled">정리된 보장이 없어요.</p>
        ) : (
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {s.totals.map((t) => (
              <div key={t.category} className="flex justify-between gap-3">
                <dt className="text-b4-r text-body">{t.category}</dt>
                <dd className="text-b4-b text-title">{formatWon(t.amount)}</dd>
              </div>
            ))}
          </dl>
        )}
      </Card>

      {s.remodel ? (
        <Card title="변경 제안 — 지금 → 변경 후">
          <p className="text-b3-m text-title">
            월 보험료 {formatWon(s.remodel.premium.before)} →{" "}
            {formatWon(s.remodel.premium.after)}
          </p>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-gray-200">
                  <th className={TH}>분야</th>
                  <th className={cn(TH, "text-right")}>지금</th>
                  <th className={cn(TH, "text-right")}>변경 후</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {s.remodel.rows.map((r) => (
                  <tr key={r.category}>
                    <td className={TD}>{r.category}</td>
                    <td className={cn(TD, "text-right whitespace-nowrap")}>
                      {formatWon(r.before)}
                    </td>
                    <td
                      className={cn(
                        TD,
                        "text-b4-b text-title text-right whitespace-nowrap",
                      )}
                    >
                      {formatWon(r.after)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <Card title={`계약 ${s.contracts.length}건`}>
        <ul className="flex flex-col divide-y divide-gray-200">
          {s.contracts.map((c, i) => (
            <li key={i} className="flex flex-col gap-1 py-3 first:pt-0">
              <p className="text-b3-m text-title">
                {c.insurer} {c.productName}
              </p>
              <p className="text-caption1-m text-gray-600">
                {c.status} · 월 {formatWon(c.monthlyPremium)}
                {c.startDate ? ` · 계약 ${c.startDate}` : ""}
                {c.maturityDate ? ` · 만기 ${c.maturityDate}` : ""}
              </p>
              {c.coverages.length ? (
                <ul className="mt-1 flex flex-col gap-0.5">
                  {c.coverages.map((v, j) => (
                    <li key={j} className="flex justify-between gap-3">
                      <span className="text-b4-r text-body">{v.name}</span>
                      <span className="text-b4-r text-body whitespace-nowrap">
                        {formatWon(v.amount)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      </Card>

      {/* 법정 고지(G-15) — 고정 문구. 화면에서 고칠 수 없다. */}
      <footer
        aria-label="필수 안내"
        className="flex break-inside-avoid flex-col gap-2 rounded-2xl bg-gray-100 p-5"
      >
        <p className="text-b4-b text-title">
          분석 주체: {s.planner.affiliation} {s.planner.name} ·{" "}
          {s.planner.phone}
        </p>
        <p className="text-caption1-m text-body">
          준법감시필 {s.planner.complianceNo} (유효기간{" "}
          {s.planner.complianceUntil})
        </p>
        <ul className="flex list-disc flex-col gap-1 pl-4">
          {LEGAL_NOTICES.map((n) => (
            <li key={n} className="text-caption1-r text-body">
              {n}
            </li>
          ))}
        </ul>
      </footer>
    </div>
  );
}
