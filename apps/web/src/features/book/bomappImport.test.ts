import { emptyBook } from "./book";
import { BomappFormatError, importBomapp } from "./bomappImport";

const NOW = "2026-12-02T05:00:00Z";

// 실제 보맵 내보내기와 같은 모양의 가명 자료.
const file = () => ({
  source: "bomapp-planner",
  version: 1,
  exportedAt: NOW,
  customers: [
    {
      plannerMemberId: 1,
      memberId: 7,
      name: "김가나",
      birthDate: "1985-03-04",
      gender: "M",
      report: { pdfB64: "AAAA", at: NOW },
      policies: [
        {
          insuranceId: 101,
          insurerName: "가상손해보험",
          productName: "가상 간편건강보험",
          insuranceStatus: "정상",
          insuranceType: "질병(건강)보험",
          issueDate: "2024-11-20",
          maturityDate: "9999-12-31",
          isRenewal: true,
          monthlyPaymentAmount: 87_000,
          primaryInsuredName: "김가나",
          isPrimaryInsuredMyself: true,
          riders: [
            {
              name: "일반암 진단비",
              joinAmount: 30_000_000,
              maturityDate: "2044-11-20",
              contractStatus: "정상",
              isMyContract: true,
            },
            {
              name: "질병 수술비",
              joinAmount: 300_000,
              maturityDate: "2025-11-20",
              contractStatus: "만기",
              isMyContract: true,
            },
            {
              name: "배우자 상해 사망",
              joinAmount: 100_000_000,
              maturityDate: "2044-11-20",
              contractStatus: "정상",
              isMyContract: false,
            },
          ],
        },
        {
          insuranceId: 102,
          insurerName: "가상생명보험",
          productName: "가상 종신보험",
          insuranceStatus: "소멸",
          issueDate: "2010-01-05",
          maturityDate: "2020-01-05",
          monthlyPaymentAmount: 0,
          primaryInsuredName: "김다라",
          isPrimaryInsuredMyself: false,
          riders: [
            {
              name: "주계약",
              joinAmount: 50_000_000,
              maturityDate: "2020-01-05",
              contractStatus: "정상",
              isMyContract: true,
            },
          ],
        },
      ],
    },
  ],
});

describe("보맵 가져오기", () => {
  it("고객·계약·담보로 옮긴다", () => {
    const { book, summary } = importBomapp(emptyBook(), file(), NOW);
    expect(summary).toEqual({ customers: 1, contracts: 2, coverages: 3 });
    expect(book.customers["bomapp-m7"]).toEqual({
      id: "bomapp-m7",
      name: "김가나",
      birthDate: "1985-03-04",
      gender: "M",
      createdAt: NOW,
      updatedAt: NOW,
    });
    expect(book.contracts["bomapp-p101"]).toMatchObject({
      customerId: "bomapp-m7",
      insurer: "가상손해보험",
      status: "유지",
      monthlyPremium: 87_000,
      startDate: "2024-11-20",
      maturityDate: undefined,
      renewal: true,
      insuredName: undefined,
      source: "bomapp",
    });
  });

  it("끝난 특약은 표시하고, 다른 피보험자 몫은 뺀다", () => {
    const { book } = importBomapp(emptyBook(), file(), NOW);
    expect(book.contracts["bomapp-p101"]!.coverages).toEqual([
      { name: "일반암 진단비", amount: 30_000_000, maturityDate: "2044-11-20" },
      {
        name: "질병 수술비",
        amount: 300_000,
        maturityDate: "2025-11-20",
        ended: true,
      },
    ]);
  });

  it("소멸 계약은 해지로, 그 담보는 끝난 것으로, 피보험자가 다르면 이름을 남긴다", () => {
    const k = importBomapp(emptyBook(), file(), NOW).book.contracts[
      "bomapp-p102"
    ]!;
    expect(k).toMatchObject({ status: "해지", insuredName: "김다라" });
    expect(k.coverages[0]!.ended).toBe(true);
  });

  it("다시 가져와도 늘어나지 않고, 앱에서 적은 연락처·리모델링 표시는 지킨다", () => {
    const first = importBomapp(emptyBook(), file(), NOW).book;
    const edited = {
      ...first,
      customers: {
        "bomapp-m7": {
          ...first.customers["bomapp-m7"]!,
          phone: "010-0000-0000",
          lastContactAt: "2026-12-01",
        },
      },
      contracts: {
        ...first.contracts,
        "bomapp-p101": {
          ...first.contracts["bomapp-p101"]!,
          remodel: "해지" as const,
        },
      },
    };
    const again = importBomapp(edited, file(), "2026-12-03T00:00:00Z").book;
    expect(Object.keys(again.customers)).toHaveLength(1);
    expect(Object.keys(again.contracts)).toHaveLength(2);
    expect(again.customers["bomapp-m7"]).toMatchObject({
      phone: "010-0000-0000",
      lastContactAt: "2026-12-01",
      createdAt: NOW,
    });
    expect(again.contracts["bomapp-p101"]!.remodel).toBe("해지");
  });

  it("설계사가 고친 담보·새로 넣은 담보는 지키고, 지운 담보는 되살리지 않는다", () => {
    const first = importBomapp(emptyBook(), file(), NOW).book;
    const k = first.contracts["bomapp-p101"]!;
    const edited = {
      ...first,
      contracts: {
        ...first.contracts,
        "bomapp-p101": {
          ...k,
          removedCoverages: ["질병 수술비"],
          coverages: [
            {
              ...k.coverages[0]!,
              amount: 50_000_000,
              details: [
                {
                  label: "1종",
                  amount: 100_000,
                  category: "수술 1종" as const,
                },
              ],
              edited: true,
            },
            { name: "직접 넣은 보장", amount: 1_000_000, edited: true },
          ],
        },
      },
    };
    const again = importBomapp(edited, file(), "2026-12-03T00:00:00Z").book
      .contracts["bomapp-p101"]!;
    expect(again.coverages.map((c) => c.name).sort()).toEqual([
      "일반암 진단비",
      "직접 넣은 보장",
    ]);
    expect(
      again.coverages.find((c) => c.name === "일반암 진단비"),
    ).toMatchObject({
      amount: 50_000_000,
      details: [{ label: "1종", amount: 100_000, category: "수술 1종" }],
    });
    expect(again.removedCoverages).toEqual(["질병 수술비"]);
  });

  it("리포트 PDF 같은 나머지 칸은 장부에 넣지 않는다", () => {
    expect(
      JSON.stringify(importBomapp(emptyBook(), file(), NOW).book),
    ).not.toContain("pdfB64");
  });

  it("보맵 파일이 아니면 장부를 건드리지 않고 알린다", () => {
    expect(() =>
      importBomapp(emptyBook(), { source: "other", customers: [] }, NOW),
    ).toThrow(BomappFormatError);
    expect(() =>
      importBomapp(emptyBook(), { ...file(), customers: [{ name: "" }] }, NOW),
    ).toThrow(BomappFormatError);
  });
});
