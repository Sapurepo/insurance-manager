"use client";

import { Input } from "@insurance/ui";
import { ExternalLink } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { searchPortals } from "@/features/insurers/portals";

const GROUPS = ["생명보험", "손해보험"] as const;

/** 보험사 전산 바로가기. 드라이브 연결 없이도 쓸 수 있다. */
export default function InsurersPage() {
  const [query, setQuery] = useState("");
  const found = searchPortals(query);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-h4 text-title mr-auto">보험사 전산</h1>
        <Input
          type="search"
          aria-label="보험사 검색"
          placeholder="보험사 이름 검색"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="order-last w-full sm:order-none sm:w-56"
        />
      </div>

      {found.length === 0 ? (
        <p className="text-b3-r text-disabled rounded-2xl bg-white p-6 shadow-xs">
          찾는 보험사가 없어요.
        </p>
      ) : null}
      {GROUPS.map((group) => {
        const rows = found.filter((p) => p.group === group);
        if (rows.length === 0) return null;
        return (
          <section
            key={group}
            className="flex flex-col gap-3 rounded-2xl bg-white p-6 shadow-xs"
          >
            <h2 className="text-h5 text-title">
              {group} {rows.length}곳
            </h2>
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {rows.map((p) => (
                <li key={p.name}>
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-b4-m text-title hover:border-primary hover:text-primary flex h-12 items-center gap-2 rounded-lg border border-gray-300 px-3 transition-colors"
                  >
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <ExternalLink
                      aria-hidden
                      className="hidden size-4 shrink-0 text-gray-500 sm:block"
                    />
                    <span className="sr-only">전산 새 창으로 열기</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        );
      })}

      <p className="text-caption1-r text-body">
        보험사 전산은 새 창에서 열려요. 주소는 보험사 사정으로 바뀔 수 있고,
        로그인은 각 보험사 전산에서 직접 해요. 이 서비스는 보험사 전산에
        접속하거나 정보를 가져오지 않아요.
      </p>
      <Link
        href="/settings/about"
        className="text-caption1-m self-start text-gray-600 hover:underline"
      >
        정보 · 오픈소스 크레딧
      </Link>
    </div>
  );
}
