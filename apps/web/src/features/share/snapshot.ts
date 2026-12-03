import {
  buildRemodel,
  type Change,
  contractsOf,
  coverageTotals,
} from "@/features/book/analysis";
import type { Book, ContractStatus } from "@/features/book/book";
import {
  COVERAGE_CATEGORIES,
  type CoverageCategory,
} from "@/features/book/coverageCategory";

export const SHARE_SCHEMA = "share/1";

/** 리포트 하단 법정 고지에 들어가는 분석 주체(G-15). */
export interface SharePlanner {
  name: string;
  /** 소속 GA */
  affiliation: string;
  phone: string;
  /** 준법감시필 번호 */
  complianceNo: string;
  /** 준법감시필 유효기간 — 적힌 그대로 */
  complianceUntil: string;
}

/**
 * 고객에게 보내는 내용 전부(G-4). 여기 없는 것은 나가지 않는다 —
 * 연락처·생년월일·메모·병력 확인 기록·증권번호·계약자/수익자 이름은 넣지 않는다.
 * 칸을 늘리면 snapshot.test.ts 가 깨진다. 의도한 변경일 때만 테스트를 함께 고친다.
 */
export interface ShareSnapshot {
  schema: typeof SHARE_SCHEMA;
  /** 만든 날 YYYY-MM-DD */
  createdAt: string;
  customerName: string;
  planner: SharePlanner;
  contracts: {
    insurer: string;
    productName: string;
    status: ContractStatus;
    monthlyPremium: number;
    startDate?: string;
    maturityDate?: string;
    coverages: { name: string; amount: number }[];
  }[];
  /** 유지 중인 계약의 분야별 합계(0 인 분야는 뺀다) */
  totals: { category: CoverageCategory; amount: number }[];
  /** 리모델링 비교 — 바뀌는 것이 있을 때만 */
  remodel?: {
    premium: { before: number; after: number; diff: number };
    rows: {
      category: CoverageCategory;
      before: number;
      after: number;
      diff: number;
      change: Change;
    }[];
  };
}

/** 유지 중·가입 예정 계약만 담는다. 끝난 담보와 만기·해지 계약은 뺀다. */
export function buildSnapshot(
  book: Book,
  customerId: string,
  planner: SharePlanner,
  today: string,
): ShareSnapshot {
  const customer = book.customers[customerId];
  if (!customer) throw new Error("고객을 찾지 못했어요.");
  const all = contractsOf(book, customerId);
  const shown = all
    .filter((c) => c.status === "유지" || c.status === "가입 예정")
    .sort(
      (a, b) =>
        a.status.localeCompare(b.status, "ko") ||
        (a.startDate ?? "").localeCompare(b.startDate ?? ""),
    );
  const totals = coverageTotals(all.filter((c) => c.status === "유지"));
  const remodel = buildRemodel(all);
  return {
    schema: SHARE_SCHEMA,
    createdAt: today,
    customerName: customer.name,
    planner: {
      name: planner.name.trim(),
      affiliation: planner.affiliation.trim(),
      phone: planner.phone.trim(),
      complianceNo: planner.complianceNo.trim(),
      complianceUntil: planner.complianceUntil.trim(),
    },
    contracts: shown.map((c) => ({
      insurer: c.insurer,
      productName: c.productName,
      status: c.status,
      monthlyPremium: c.monthlyPremium,
      ...(c.startDate ? { startDate: c.startDate } : {}),
      ...(c.maturityDate ? { maturityDate: c.maturityDate } : {}),
      coverages: c.coverages
        .filter((v) => !v.ended)
        .map((v) => ({ name: v.name, amount: v.amount })),
    })),
    totals: COVERAGE_CATEGORIES.filter((c) => totals[c] > 0).map((c) => ({
      category: c,
      amount: totals[c],
    })),
    ...(remodel.unchanged
      ? {}
      : {
          remodel: {
            premium: remodel.premium,
            rows: remodel.rows.map((r) => ({
              category: r.category,
              before: r.before,
              after: r.after,
              diff: r.diff,
              change: r.change,
            })),
          },
        }),
  };
}

/** 법정 고지에 필요한 칸이 모두 찼는지(G-15, G-17). 비어 있으면 링크를 만들 수 없다. */
export const plannerComplete = (p: SharePlanner) =>
  Object.values(p).every((v) => v.trim() !== "");
