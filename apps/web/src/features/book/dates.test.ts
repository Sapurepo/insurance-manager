import { addMonths, ageOn, diffDays, insuranceAge, nextAnnual } from "./dates";

describe("날짜 계산", () => {
  it("달력 개월 — 없는 날은 말일로", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2024-11-30", 25)).toBe("2026-12-30");
    expect(addMonths("2024-02-29", 12)).toBe("2025-02-28");
  });

  it("일수 차이", () => {
    expect(diffDays("2026-12-02", "2027-01-01")).toBe(30);
    expect(diffDays("2026-12-02", "2026-12-01")).toBe(-1);
  });

  it("다음 생일 — 당일 포함, 지났으면 내년", () => {
    expect(nextAnnual("12-02", "2026-12-02")).toBe("2026-12-02");
    expect(nextAnnual("12-01", "2026-12-02")).toBe("2027-12-01");
    expect(nextAnnual("02-29", "2026-12-02")).toBe("2027-02-28");
  });

  it("만 나이와 보험나이(6개월 지나면 +1)", () => {
    expect(ageOn("1980-06-15", "2026-06-14")).toBe(45);
    expect(ageOn("1980-06-15", "2026-06-15")).toBe(46);
    expect(insuranceAge("1980-06-15", "2026-12-14")).toBe(46);
    expect(insuranceAge("1980-06-15", "2026-12-15")).toBe(47);
  });
});
