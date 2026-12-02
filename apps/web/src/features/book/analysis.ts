import type { Book, Contract, Coverage } from "./book";
import {
  categorize,
  COVERAGE_CATEGORIES,
  type CoverageCategory,
} from "./coverageCategory";

export type Totals = Record<CoverageCategory, number>;

const zero = (): Totals =>
  Object.fromEntries(COVERAGE_CATEGORIES.map((c) => [c, 0])) as Totals;

export const contractsOf = (book: Book, customerId: string) =>
  Object.values(book.contracts).filter((c) => c.customerId === customerId);

/** 담보의 분야 — 설계사가 정했으면 그것, 아니면 이름으로 자동 분류. */
export const categoryOf = (cov: Coverage): CoverageCategory =>
  cov.category ?? categorize(cov.name);

/** 끝난 담보를 뺀 분야별 가입금액 합계(원). */
export function coverageTotals(contracts: Contract[]): Totals {
  const totals = zero();
  for (const contract of contracts) {
    for (const cov of contract.coverages) {
      if (cov.ended) continue;
      // 세부 금액(종별 등)을 넣은 담보는 가입금액 대신 그 줄들을 각 분야에 더한다.
      if (cov.details?.length) {
        for (const d of cov.details) totals[d.category] += d.amount;
      } else {
        totals[categoryOf(cov)] += cov.amount;
      }
    }
  }
  return totals;
}

export const premiumOf = (contracts: Contract[]) =>
  contracts.reduce((sum, c) => sum + c.monthlyPremium, 0);

export type Change = "증가" | "감소" | "신규" | "삭제" | "같음";

export interface Remodel {
  premium: { before: number; after: number; diff: number };
  rows: {
    category: CoverageCategory;
    before: number;
    after: number;
    diff: number;
    change: Change;
  }[];
  /** 비교할 변경(해지로 표시한 계약·가입 예정 계약)이 하나도 없다. */
  unchanged: boolean;
}

/**
 * 리모델링 비교: 지금 = 유지 중인 계약, 변경 후 = (유지 중 − 해지로 표시한 것) + 가입 예정.
 * 만기·해지 계약은 어느 쪽에도 넣지 않는다.
 */
export function buildRemodel(contracts: Contract[]): Remodel {
  const before = contracts.filter((c) => c.status === "유지");
  const after = [
    ...before.filter((c) => c.remodel !== "해지"),
    ...contracts.filter((c) => c.status === "가입 예정"),
  ];
  const b = coverageTotals(before);
  const a = coverageTotals(after);
  const rows = COVERAGE_CATEGORIES.filter((c) => b[c] > 0 || a[c] > 0).map(
    (category) => {
      const diff = a[category] - b[category];
      const change: Change =
        b[category] === 0
          ? "신규"
          : a[category] === 0
            ? "삭제"
            : diff > 0
              ? "증가"
              : diff < 0
                ? "감소"
                : "같음";
      return {
        category,
        before: b[category],
        after: a[category],
        diff,
        change,
      };
    },
  );
  const pb = premiumOf(before);
  const pa = premiumOf(after);
  return {
    premium: { before: pb, after: pa, diff: pa - pb },
    rows,
    unchanged:
      before.length === after.length && before.every((c) => after.includes(c)),
  };
}

/** 1,500만원 · 3억원 · 20만원 처럼 읽기 쉬운 금액. */
export function formatWon(won: number) {
  if (won === 0) return "0원";
  const sign = won < 0 ? "-" : "";
  const abs = Math.abs(won);
  const eok = Math.floor(abs / 100_000_000);
  const man = Math.floor((abs % 100_000_000) / 10_000);
  const rest = abs % 10_000;
  if (eok === 0 && man === 0) return `${sign}${rest.toLocaleString("ko-KR")}원`;
  const parts = [
    eok ? `${eok.toLocaleString("ko-KR")}억` : "",
    man ? `${man.toLocaleString("ko-KR")}만` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return `${sign}${parts}원`;
}
