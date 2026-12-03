import { addReminder, saveContract, saveCustomer } from "./actions";
import { type Book, emptyBook } from "./book";
import {
  calendarEvents,
  listContracts,
  performance,
  performanceYears,
} from "./overview";

const NOW = "2026-01-01T00:00:00.000Z";

function fixture(): Book {
  let b = emptyBook();
  b = saveCustomer(b, "c1", { name: "김가나", birthDate: "1985-03-04" }, NOW);
  b = saveCustomer(b, "c2", { name: "이다라", birthDate: "1992-02-29" }, NOW);
  const base = { coverages: [], status: "유지" as const };
  b = saveContract(
    b,
    "k1",
    {
      ...base,
      customerId: "c1",
      insurer: "가상손해보험",
      productName: "건강보험",
      monthlyPremium: 80_000,
      startDate: "2026-03-10",
      maturityDate: "2046-03-10",
      policyNumber: "L123456",
      beneficiaryName: "박수익",
    },
    NOW,
  );
  b = saveContract(
    b,
    "k2",
    {
      ...base,
      customerId: "c2",
      insurer: "가상생명보험",
      productName: "종신보험",
      monthlyPremium: 120_000,
      startDate: "2026-03-25",
      status: "해지",
    },
    NOW,
  );
  b = saveContract(
    b,
    "k3",
    {
      ...base,
      customerId: "c2",
      insurer: "가상손해보험",
      productName: "새 제안",
      monthlyPremium: 50_000,
      startDate: "2026-05-01",
      status: "가입 예정",
    },
    NOW,
  );
  b = saveContract(
    b,
    "k4",
    {
      ...base,
      customerId: "c1",
      insurer: "가상손해보험",
      productName: "운전자보험",
      monthlyPremium: 20_000,
      startDate: "2025-12-01",
      maturityDate: "2026-03-31",
    },
    NOW,
  );
  return b;
}

describe("계약 리스트", () => {
  it("전체 계약을 최근 계약일 순으로, 고객 이름과 함께 낸다", () => {
    expect(listContracts(fixture()).map((r) => r.contract.id)).toEqual([
      "k3",
      "k2",
      "k1",
      "k4",
    ]);
    expect(listContracts(fixture())[2]!.customerName).toBe("김가나");
  });

  it("증권번호·수익자·고객명·보험사로 찾고 상태로 거른다", () => {
    const ids = (q: string, status?: "유지" | "해지") =>
      listContracts(fixture(), { query: q, status }).map((r) => r.contract.id);
    expect(ids("l1234")).toEqual(["k1"]);
    expect(ids("박수익")).toEqual(["k1"]);
    expect(ids("이다라")).toEqual(["k3", "k2"]);
    expect(ids("가상손해", "유지")).toEqual(["k1", "k4"]);
    expect(ids("", "해지")).toEqual(["k2"]);
  });
});

describe("실적", () => {
  it("계약일 기준 월별·보험사별 건수와 월 보험료 — 가입 예정은 빼고, 해지된 계약은 그 달 실적으로 남는다", () => {
    const p = performance(fixture(), 2026);
    expect(p.total).toEqual({ count: 2, premium: 200_000 });
    expect(p.months[2]).toEqual({ count: 2, premium: 200_000 });
    expect(p.months[4]).toEqual({ count: 0, premium: 0 });
    expect(p.insurers).toEqual([
      { insurer: "가상생명보험", count: 1, premium: 120_000 },
      { insurer: "가상손해보험", count: 1, premium: 80_000 },
    ]);
  });

  it("실적이 있는 해를 최근 순으로 — 올해는 실적이 없어도 넣는다", () => {
    expect(performanceYears(fixture(), 2027)).toEqual([2027, 2026, 2025]);
  });
});

describe("달력", () => {
  it("내 할 일·고객 알림·만기·생일을 날짜 순으로 낸다", () => {
    let b = fixture();
    b = addReminder(b, "r1", "c1", "2026-03-10", "갱신 안내", NOW);
    b = addReminder(b, "r2", undefined, "2026-03-02", "위촉 서류 내기", NOW);
    expect(
      calendarEvents(b, "2026-03").map((e) => [e.date, e.kind, e.text]),
    ).toEqual([
      ["2026-03-02", "todo", "위촉 서류 내기"],
      ["2026-03-04", "birthday", "김가나 · 생일"],
      ["2026-03-10", "reminder", "김가나 · 갱신 안내"],
      ["2026-03-31", "maturity", "김가나 · 만기 · 가상손해보험 운전자보험"],
    ]);
  });

  it("2월 29일 생일은 평년에 28일로 본다", () => {
    expect(calendarEvents(fixture(), "2026-02")[0]).toMatchObject({
      date: "2026-02-28",
      kind: "birthday",
    });
    expect(calendarEvents(fixture(), "2028-02")[0]!.date).toBe("2028-02-29");
  });
});
