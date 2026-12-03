import { accessLabel } from "./accessLabel";
import type { Access } from "./types";

const base: Access = {
  status: "trial",
  trialEndsAt: "2026-12-05T00:00:00Z",
  activeUntil: null,
  daysLeft: 3,
  canWrite: true,
};

describe("accessLabel", () => {
  it("체험은 남은 날, 마지막 날은 주의 색", () => {
    expect(accessLabel(base)).toEqual({
      text: "무료체험 3일 남음",
      tone: "info",
    });
    expect(accessLabel({ ...base, daysLeft: 1 }).tone).toBe("warn");
  });

  it("정식은 한국 날짜로 기한, 3일 이내면 남은 날로 주의", () => {
    const active = {
      ...base,
      status: "active" as const,
      activeUntil: "2027-01-03T16:00:00Z",
      daysLeft: 20,
    };
    expect(accessLabel(active)).toEqual({
      text: "2027. 01. 04.까지 이용",
      tone: "info",
    });
    expect(accessLabel({ ...active, daysLeft: 3 })).toEqual({
      text: "이용 기한 3일 남음",
      tone: "warn",
    });
  });

  it("만료·정지는 읽기 전용임을 글자로 알린다", () => {
    expect(
      accessLabel({ ...base, status: "expired", daysLeft: 0, canWrite: false })
        .text,
    ).toBe("이용 기한 만료 · 읽기 전용");
    expect(
      accessLabel({ ...base, status: "blocked", daysLeft: 0, canWrite: false })
        .tone,
    ).toBe("danger");
  });
});
