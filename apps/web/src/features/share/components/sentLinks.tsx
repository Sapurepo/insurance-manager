"use client";

import Link from "next/link";

import { useBook } from "@/features/book/useBook";
import { useShares } from "../api";
import { shareStatus } from "./sharePanel";

/** 오늘 화면 — 아직 살아 있는 고객 링크와 열람 여부. */
export function SentLinks() {
  const book = useBook();
  const { data: metas } = useShares();
  const rows = Object.values(book.shares)
    .map((s) => ({
      share: s,
      customer: book.customers[s.customerId],
      status: shareStatus(
        s,
        metas?.find((m) => m.id === s.serverId),
      ),
    }))
    .filter((r) => r.customer && r.status !== "폐기" && r.status !== "만료")
    .sort((a, b) => b.share.createdAt.localeCompare(a.share.createdAt));

  if (rows.length === 0)
    return (
      <p className="text-b4-r text-disabled">
        보낸 링크가 없어요. 고객 화면의 “고객 링크”에서 만들 수 있어요.
      </p>
    );
  return (
    <ul className="flex flex-col divide-y divide-gray-200">
      {rows.map(({ share, customer, status }) => (
        <li key={share.id} className="flex items-center gap-3 py-2.5">
          <Link
            href={`/customers/${share.customerId}`}
            className="text-b4-m text-title min-w-0 flex-1 truncate hover:underline"
          >
            {customer!.name}
          </Link>
          <span className="text-caption1-m whitespace-nowrap text-gray-600">
            {share.createdAt.slice(0, 10)} 보냄
          </span>
          <span
            className={
              status === "미열람"
                ? "text-ele3-b bg-warning-50 text-warning-900 rounded-sm px-2 py-0.5 whitespace-nowrap"
                : "text-ele3-b bg-success-50 text-success-800 rounded-sm px-2 py-0.5 whitespace-nowrap"
            }
          >
            {status}
          </span>
        </li>
      ))}
    </ul>
  );
}
