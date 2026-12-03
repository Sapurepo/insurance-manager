"use client";

import { Select } from "@insurance/ui";
import { todayKst } from "@insurance/domain/dates";
import { useState } from "react";

import { formatWon } from "@/features/book/analysis";
import { performance, performanceYears } from "@/features/book/overview";
import { useBook } from "@/features/book/useBook";

const TH =
  "text-caption1-m px-3 py-2 text-left whitespace-nowrap text-gray-600";
const TD = "text-b4-r text-body px-3 py-2.5 whitespace-nowrap";

/** 내 실적 — 장부의 계약일로 그때그때 센다. 수수료·환산 실적은 다루지 않는다. */
export default function PerformancePage() {
  const book = useBook();
  const thisYear = Number(todayKst().slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const p = performance(book, year);
  const peak = Math.max(1, ...p.months.map((m) => m.premium));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-h4 text-title mr-auto">내 실적</h1>
        <Select
          aria-label="연도"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
          className="w-28"
        >
          {performanceYears(book, thisYear).map((y) => (
            <option key={y} value={y}>
              {y}년
            </option>
          ))}
        </Select>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="flex flex-col gap-1 rounded-2xl bg-white p-5 shadow-xs">
          <span className="text-b4-m text-gray-600">신계약</span>
          <span className="text-h3 text-title">{p.total.count}건</span>
        </div>
        <div className="flex flex-col gap-1 rounded-2xl bg-white p-5 shadow-xs">
          <span className="text-b4-m text-gray-600">월 보험료 합계</span>
          <span className="text-h3 text-title">
            {formatWon(p.total.premium)}
          </span>
        </div>
      </div>

      <section className="flex flex-col gap-3 rounded-2xl bg-white p-6 shadow-xs">
        <h2 className="text-h5 text-title">월별</h2>
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-gray-200">
              <th className={TH}>월</th>
              <th className={`${TH} text-right`}>건수</th>
              <th className={`${TH} text-right`}>월 보험료</th>
              <th className={`${TH} hidden w-1/2 sm:table-cell`} aria-hidden />
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {p.months.map((m, i) => (
              <tr key={i}>
                <td className={TD}>{i + 1}월</td>
                <td className={`${TD} text-right`}>{m.count}건</td>
                <td className={`${TD} text-right`}>{formatWon(m.premium)}</td>
                <td className={`${TD} hidden sm:table-cell`} aria-hidden>
                  <div
                    className="bg-primary h-2 rounded-full"
                    style={{ width: `${(m.premium / peak) * 100}%` }}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="flex flex-col gap-3 rounded-2xl bg-white p-6 shadow-xs">
        <h2 className="text-h5 text-title">보험사별</h2>
        {p.insurers.length === 0 ? (
          <p className="text-b4-r text-disabled">
            {year}년에 계약일이 있는 계약이 없어요.
          </p>
        ) : (
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-gray-200">
                <th className={TH}>보험사</th>
                <th className={`${TH} text-right`}>건수</th>
                <th className={`${TH} text-right`}>월 보험료</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {p.insurers.map((r) => (
                <tr key={r.insurer}>
                  <td className={TD}>{r.insurer}</td>
                  <td className={`${TD} text-right`}>{r.count}건</td>
                  <td className={`${TD} text-right`}>{formatWon(r.premium)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="text-caption1-r text-gray-600">
          계약일이 그 해에 있는 계약을 세요. “가입 예정”은 빼고, 나중에
          해지·만기가 된 계약은 계약한 달의 실적으로 남겨요. 수수료·환산 실적은
          계산하지 않아요.
        </p>
      </section>
    </div>
  );
}
