import { describe, expect, it } from "vitest";
import { activeUntilFrom, computeAccess } from "./access.js";

const d = (iso: string) => new Date(iso);
const pay = (
  confirmedAt: string,
  days = 30,
  revertedAt: string | null = null,
) => ({
  confirmedAt: d(confirmedAt),
  days,
  revertedAt: revertedAt ? d(revertedAt) : null,
});
const TRIAL_END = d("2026-12-05T00:00:00Z");

describe("activeUntilFrom", () => {
  it("입금이 없으면 null", () => {
    expect(activeUntilFrom(TRIAL_END, [])).toBeNull();
  });

  it("체험 중 입금은 체험 종료일 뒤부터 센다", () => {
    expect(activeUntilFrom(TRIAL_END, [pay("2026-12-03T00:00:00Z")])).toEqual(
      d("2027-01-04T00:00:00Z"),
    );
  });

  it("만료 뒤 입금은 입금일부터, 연속 입금은 이어 붙인다", () => {
    const until = activeUntilFrom(TRIAL_END, [
      pay("2027-01-20T00:00:00Z"),
      pay("2027-01-25T00:00:00Z"),
    ]);
    expect(until).toEqual(d("2027-03-21T00:00:00Z"));
  });

  it("되돌린 입금은 빼고 계산한다", () => {
    const until = activeUntilFrom(TRIAL_END, [
      pay("2026-12-10T00:00:00Z"),
      pay("2026-12-11T00:00:00Z", 30, "2026-12-11T01:00:00Z"),
    ]);
    expect(until).toEqual(d("2027-01-09T00:00:00Z"));
  });
});

describe("computeAccess", () => {
  const user = { trialEndsAt: TRIAL_END, blockedAt: null };

  it("체험 중 — 남은 날 올림, 쓰기 가능", () => {
    expect(computeAccess(user, null, d("2026-12-02T12:00:00Z"))).toMatchObject({
      status: "trial",
      daysLeft: 3,
      canWrite: true,
    });
  });

  it("체험 끝 = 만료, 읽기 전용", () => {
    expect(computeAccess(user, null, TRIAL_END)).toMatchObject({
      status: "expired",
      daysLeft: 0,
      canWrite: false,
    });
  });

  it("이용 기한 안이면 정식", () => {
    expect(
      computeAccess(user, d("2027-01-04T00:00:00Z"), d("2027-01-01T00:00:00Z")),
    ).toMatchObject({ status: "active", daysLeft: 3, canWrite: true });
  });

  it("정지는 기한이 남아도 읽기 전용", () => {
    expect(
      computeAccess(
        { ...user, blockedAt: d("2026-12-02T00:00:00Z") },
        d("2027-01-04T00:00:00Z"),
        d("2026-12-03T00:00:00Z"),
      ),
    ).toMatchObject({ status: "blocked", canWrite: false });
  });
});
