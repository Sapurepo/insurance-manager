"use client";

import { Button, Input } from "@insurance/ui";
import Link from "next/link";
import { useState } from "react";

import { contractsOf, formatWon, premiumOf } from "@/features/book/analysis";
import { CustomerDrawer } from "@/features/book/components/customerForm";
import { ImportDrawer } from "@/features/book/components/importDrawer";
import { ageOn, todayKst } from "@insurance/domain/dates";
import { useBook } from "@/features/book/useBook";

export default function CustomersPage() {
  const book = useBook();
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const today = todayKst();

  const customers = Object.values(book.customers)
    .filter(
      (c) =>
        !query.trim() ||
        c.name.includes(query.trim()) ||
        c.phone?.includes(query.trim()),
    )
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-h4 text-title mr-auto">
          고객 {Object.keys(book.customers).length}명
        </h1>
        <Input
          type="search"
          aria-label="고객 검색"
          placeholder="이름·연락처 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-48"
        />
        <Button variant="grayLine" size="lg" onClick={() => setImporting(true)}>
          자료 가져오기
        </Button>
        <Button size="lg" onClick={() => setAdding(true)}>
          고객 추가
        </Button>
      </div>

      {customers.length === 0 ? (
        <p className="text-b3-r text-disabled rounded-2xl bg-white p-6 shadow-xs">
          {query
            ? "찾는 고객이 없어요."
            : "아직 고객이 없어요. 고객을 추가하거나 엑셀·보맵 자료를 가져오세요."}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-200 rounded-2xl bg-white shadow-xs">
          {customers.map((c) => {
            const active = contractsOf(book, c.id).filter(
              (k) => k.status === "유지",
            );
            return (
              <li key={c.id}>
                <Link
                  href={`/customers/${c.id}`}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 hover:bg-gray-50"
                >
                  <span className="text-b2-m text-title">{c.name}</span>
                  <span className="text-b4-r mr-auto text-gray-600">
                    {c.birthDate ? `만 ${ageOn(c.birthDate, today)}세` : ""}
                    {c.phone ? ` · ${c.phone}` : ""}
                  </span>
                  <span className="text-b4-m text-body">
                    유지 {active.length}건 · 월 {formatWon(premiumOf(active))}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <CustomerDrawer open={adding} onOpenChange={setAdding} />
      <ImportDrawer open={importing} onOpenChange={setImporting} />
    </div>
  );
}
