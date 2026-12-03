"use client";

import { cn, Input, Select } from "@insurance/ui";
import Link from "next/link";
import { useState } from "react";

import { formatWon } from "@/features/book/analysis";
import type { ContractStatus } from "@/features/book/book";
import { listContracts } from "@/features/book/overview";
import { useBook } from "@/features/book/useBook";

const STATUSES: ContractStatus[] = ["유지", "가입 예정", "만기", "해지"];

const STATUS_STYLE: Record<ContractStatus, string> = {
  유지: "bg-success-50 text-success-800",
  "가입 예정": "bg-primary-50 text-primary-700",
  만기: "bg-gray-100 text-gray-700",
  해지: "bg-gray-100 text-gray-700",
};

const TH =
  "text-caption1-m px-3 py-2 text-left whitespace-nowrap text-gray-600";
const TD = "text-b4-r text-body px-3 py-2.5 whitespace-nowrap";

/** 전체 고객의 계약을 한 표로. 고치는 일은 고객 화면에서 한다(줄을 누르면 이동). */
export default function ContractsPage() {
  const book = useBook();
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<ContractStatus | "">("");
  const rows = listContracts(book, { query, status });
  const total = Object.keys(book.contracts).length;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-h4 text-title mr-auto">
          계약{" "}
          {rows.length === total ? `${total}건` : `${rows.length} / ${total}건`}
        </h1>
        <Input
          type="search"
          aria-label="계약 검색"
          placeholder="이름·보험사·상품·증권번호"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          // 좁은 화면에서는 아랫줄을 통째로 써서 안내 글자가 잘리지 않게 한다.
          className="order-last w-full sm:order-none sm:w-56"
        />
        <Select
          aria-label="상태"
          value={status}
          onChange={(e) => setStatus(e.target.value as ContractStatus | "")}
          className="w-32 shrink-0"
        >
          <option value="">모든 상태</option>
          {STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </Select>
      </div>

      {rows.length === 0 ? (
        <p className="text-b3-r text-disabled rounded-2xl bg-white p-6 shadow-xs">
          {total
            ? "찾는 계약이 없어요."
            : "아직 계약이 없어요. 고객 화면에서 계약을 추가하거나 자료를 가져오세요."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-white shadow-xs">
          <table className="w-full border-collapse">
            <thead>
              <tr className="border-b border-gray-200">
                {[
                  "상태",
                  "고객",
                  "보험사 · 상품",
                  "증권번호",
                  "계약자",
                  "피보험자",
                  "수익자",
                  "월 보험료",
                  "납입",
                  "계약일",
                  "만기일",
                ].map((h) => (
                  <th key={h} className={TH}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {rows.map(({ contract: c, customerName }) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className={TD}>
                    <span
                      className={cn(
                        "text-ele3-b rounded-sm px-2 py-0.5",
                        STATUS_STYLE[c.status],
                      )}
                    >
                      {c.status}
                    </span>
                  </td>
                  <td className={TD}>
                    <Link
                      href={`/customers/${c.customerId}`}
                      className="text-b4-m text-primary hover:underline"
                    >
                      {customerName}
                    </Link>
                  </td>
                  <td className={cn(TD, "text-title max-w-72 truncate")}>
                    <span title={`${c.insurer} ${c.productName}`}>
                      {c.insurer} {c.productName}
                    </span>
                  </td>
                  <td className={TD}>{c.policyNumber ?? "-"}</td>
                  {/* 비어 있으면 고객 본인 */}
                  <td className={TD}>{c.holderName ?? customerName}</td>
                  <td className={TD}>{c.insuredName ?? customerName}</td>
                  <td className={TD}>{c.beneficiaryName ?? "-"}</td>
                  <td className={cn(TD, "text-right")}>
                    {formatWon(c.monthlyPremium)}
                  </td>
                  <td className={TD}>
                    {[c.payPeriod, c.payCycle].filter(Boolean).join(" · ") ||
                      "-"}
                  </td>
                  <td className={TD}>{c.startDate ?? "-"}</td>
                  <td className={TD}>{c.maturityDate ?? "-"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
