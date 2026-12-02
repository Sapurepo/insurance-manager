import { addCustomer, removeCustomer } from "./actions";
import { emptyBook } from "./book";
import { assertNoLoss } from "./merge";

const NOW = "2026-12-02T01:00:00Z";

describe("고객 추가·삭제", () => {
  it("이름 앞뒤 공백을 지우고 추가한다", () => {
    expect(
      addCustomer(emptyBook(), "  김가나 ", NOW, "c1").customers.c1,
    ).toEqual({
      id: "c1",
      name: "김가나",
      updatedAt: NOW,
    });
  });

  it("삭제하면 그 고객의 계약·메모도 지우고 지운 기록을 남긴다 — 저장 안전 검사도 통과", () => {
    const book = {
      ...addCustomer(
        addCustomer(emptyBook(), "김가나", NOW, "c1"),
        "이다라",
        NOW,
        "c2",
      ),
      contracts: {
        k1: {
          id: "k1",
          customerId: "c1",
          insurer: "가상손보",
          productName: "가상 건강보험",
          status: "유지" as const,
          monthlyPremium: 50000,
          coverages: [],
          updatedAt: NOW,
        },
      },
      memos: {
        m1: { id: "m1", customerId: "c1", body: "메모", updatedAt: NOW },
      },
    };
    const next = removeCustomer(book, "c1", "2026-12-02T02:00:00Z");
    expect(Object.keys(next.customers)).toEqual(["c2"]);
    expect(next.contracts).toEqual({});
    expect(next.memos).toEqual({});
    expect(Object.keys(next.tombstones).sort()).toEqual(["c1", "k1", "m1"]);
    expect(() => assertNoLoss(book, next)).not.toThrow();
  });
});
