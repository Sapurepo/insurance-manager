"use client";

import Link from "next/link";
import { notFound } from "next/navigation";

import {
  addMemo,
  addReminder,
  saveContract,
  saveCustomer,
} from "@/features/book/actions";
import { type Book, emptyBook } from "@/features/book/book";
import { loadPreviewBook } from "@/features/book/store";

// 개발 전용 미리보기 — 로그인·드라이브 없이 가짜 장부(전부 가명)로 실제 화면을 띄워 모양을 확인한다.
// 운영 빌드에서는 404. 여기서 고친 내용은 어디에도 저장되지 않는다.
const NOW = "2026-01-05T00:00:00Z";
const LONG =
  "무배당 아주아주 긴 이름의 간편종합건강보험 플러스 프리미엄(25.05)_(2종)(20년갱신형)(해약환급금 미지급형Ⅲ)";

function fakeBook(): Book {
  let book = saveCustomer(
    emptyBook(),
    "c1",
    {
      name: "김가나",
      birthDate: "1985-12-05",
      gender: "M",
      phone: "010-0000-0000",
    },
    NOW,
  );
  book = saveCustomer(book, "c2", { name: "이다라" }, NOW);
  const contract = (
    id: string,
    over: Partial<Parameters<typeof saveContract>[2]>,
  ) => {
    book = saveContract(
      book,
      id,
      {
        customerId: "c1",
        insurer: "가상손해보험",
        productName: "가상 건강보험",
        status: "유지",
        monthlyPremium: 80_000,
        coverages: [],
        ...over,
      },
      NOW,
    );
  };
  contract("k1", {
    productName: LONG,
    startDate: "2024-12-20",
    coverages: [
      { name: "일반암 진단비", amount: 30_000_000 },
      { name: "상해 1~5종 수술비(1종)", amount: 300_000 },
      { name: "질병 입원일당", amount: 30_000, maturityDate: "2026-12-20" },
    ],
  });
  contract("k2", {
    insurer: "가상생명보험",
    productName: "가상 종신보험",
    status: "만기",
    startDate: "2010-01-05",
    monthlyPremium: 0,
  });
  contract("k3", {
    insurer: "가상화재보험",
    productName: `${LONG} 제안`,
    status: "가입 예정",
    monthlyPremium: 60_000,
    coverages: [{ name: "일반암 진단비", amount: 50_000_000 }],
  });
  contract("k4", {
    insurer: "가상손해보험",
    productName: "짧은 이름",
    status: "해지",
    startDate: "2015-03-01",
    monthlyPremium: 0,
  });
  book = addMemo(book, "m1", "c1", "실손 전환 문의", NOW);
  return addReminder(book, "r1", "c1", "2026-01-10", "갱신 안내 전화", NOW);
}

const SCREENS = [
  { href: "/", label: "오늘" },
  { href: "/customers", label: "고객 목록" },
  { href: "/customers/c1", label: "고객 상세" },
  { href: "/customers/c1/disclosure", label: "병력 확인" },
  { href: "/contracts", label: "계약 리스트" },
  { href: "/performance", label: "실적" },
  { href: "/insurers", label: "보험사 전산" },
];

export default function PreviewPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="page-gutter flex flex-col gap-3 py-10">
      <h1 className="text-h4 text-title">화면 미리보기(개발 전용)</h1>
      <p className="text-b3-r text-body">
        가짜 장부로 실제 화면을 엽니다. 고친 내용은 저장되지 않아요.
      </p>
      <nav className="text-b2-m text-primary flex flex-col gap-2">
        {SCREENS.map((s) => (
          // 누르는 순간 가짜 장부를 올리고 이동한다(화면 사이를 오가도 장부는 메모리에 남는다).
          <Link
            key={s.href}
            href={s.href}
            onClick={() => loadPreviewBook(fakeBook())}
          >
            {s.label}
          </Link>
        ))}
      </nav>
    </main>
  );
}
