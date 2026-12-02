import { buildRemodel, coverageTotals, formatWon } from "./analysis";
import type { Contract } from "./book";

const contract = (id: string, over: Partial<Contract>): Contract => ({
  id,
  customerId: "c1",
  insurer: "가상손보",
  productName: "가상 건강보험",
  status: "유지",
  monthlyPremium: 50_000,
  coverages: [],
  updatedAt: "2026-12-02T00:00:00Z",
  ...over,
});

describe("보장 합계", () => {
  it("분야별로 더하고 끝난 담보는 뺀다", () => {
    const totals = coverageTotals([
      contract("k1", {
        coverages: [
          { name: "일반암 진단비", amount: 30_000_000 },
          { name: "유사암 진단비", amount: 5_000_000 },
          { name: "질병 수술비", amount: 300_000 },
          { name: "상해 입원일당", amount: 50_000, ended: true },
        ],
      }),
    ]);
    expect(totals["암 진단"]).toBe(35_000_000);
    expect(totals["수술"]).toBe(300_000);
    expect(totals["입원"]).toBe(0);
  });
});

describe("리모델링 비교", () => {
  const keep = contract("k1", {
    monthlyPremium: 80_000,
    coverages: [
      { name: "일반암 진단비", amount: 20_000_000 },
      { name: "상해 사망", amount: 100_000_000 },
    ],
  });
  const drop = contract("k2", {
    monthlyPremium: 40_000,
    remodel: "해지",
    coverages: [
      { name: "일반암 진단비", amount: 10_000_000 },
      { name: "질병 입원일당", amount: 30_000 },
    ],
  });
  const add = contract("k3", {
    status: "가입 예정",
    monthlyPremium: 60_000,
    coverages: [
      { name: "일반암 진단비", amount: 30_000_000 },
      { name: "뇌졸중 진단비", amount: 20_000_000 },
    ],
  });
  const expired = contract("k4", {
    status: "만기",
    monthlyPremium: 99_000,
    coverages: [{ name: "상해 사망", amount: 500_000_000 }],
  });

  it("월 보험료와 분야별 증가·신규·삭제·같음을 낸다", () => {
    const r = buildRemodel([keep, drop, add, expired]);
    expect(r.premium).toEqual({
      before: 120_000,
      after: 140_000,
      diff: 20_000,
    });
    const by = Object.fromEntries(r.rows.map((x) => [x.category, x]));
    expect(by["암 진단"]).toMatchObject({
      before: 30_000_000,
      after: 50_000_000,
      change: "증가",
    });
    expect(by["뇌혈관"]).toMatchObject({
      before: 0,
      after: 20_000_000,
      change: "신규",
    });
    expect(by["입원"]).toMatchObject({
      before: 30_000,
      after: 0,
      change: "삭제",
    });
    expect(by["사망"]).toMatchObject({
      before: 100_000_000,
      after: 100_000_000,
      change: "같음",
    });
    expect(r.unchanged).toBe(false);
  });

  it("해지 표시도 가입 예정도 없으면 바뀐 게 없다고 알린다", () => {
    expect(buildRemodel([keep, expired]).unchanged).toBe(true);
  });
});

describe("formatWon", () => {
  it.each([
    [0, "0원"],
    [50_000, "5만원"],
    [15_000_000, "1,500만원"],
    [300_000_000, "3억원"],
    [1_250_000_000, "12억 5,000만원"],
    [-20_000, "-2만원"],
    [9_900, "9,900원"],
  ])("%d → %s", (won, text) => expect(formatWon(won)).toBe(text));
});

describe("세부 금액·분야 지정", () => {
  it("세부 금액이 있으면 가입금액 대신 줄마다 고른 분야에 더한다(종 전체 합계 없음)", () => {
    const totals = coverageTotals([
      contract("k1", {
        coverages: [
          {
            name: "[갱신형][간편]상해 1~4종 수술비(시술포함)",
            amount: 200_000,
            details: [
              { label: "1종", amount: 100_000, category: "수술 1종" },
              { label: "2종", amount: 300_000, category: "수술 2종" },
            ],
          },
          { name: "상해 1~5종 수술비(1종)", amount: 300_000 },
        ],
      }),
    ]);
    expect(totals["수술 1종"]).toBe(400_000);
    expect(totals["수술 2종"]).toBe(300_000);
    expect(totals["수술"]).toBe(0);
  });

  it("설계사가 분야를 정하면 이름 자동 분류보다 우선한다", () => {
    const totals = coverageTotals([
      contract("k1", {
        coverages: [
          { name: "특별한 보장", amount: 1_000_000, category: "뇌혈관" },
        ],
      }),
    ]);
    expect(totals["뇌혈관"]).toBe(1_000_000);
    expect(totals["주계약·기타"]).toBe(0);
  });
});
