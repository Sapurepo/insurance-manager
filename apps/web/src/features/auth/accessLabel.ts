import type { Access } from "./types";

export type AccessTone = "info" | "warn" | "danger";

const dateKst = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));

/** 헤더 배지 문구와 색. 끝나기 3일 전부터 주의 색. */
export function accessLabel(access: Access): {
  text: string;
  tone: AccessTone;
} {
  switch (access.status) {
    case "trial":
      return {
        text: `무료체험 ${access.daysLeft}일 남음`,
        tone: access.daysLeft <= 1 ? "warn" : "info",
      };
    case "active":
      return access.daysLeft <= 3
        ? { text: `이용 기한 ${access.daysLeft}일 남음`, tone: "warn" }
        : { text: `${dateKst(access.activeUntil!)}까지 이용`, tone: "info" };
    case "expired":
      return { text: "이용 기한 만료 · 읽기 전용", tone: "danger" };
    case "blocked":
      return { text: "이용 정지 · 읽기 전용", tone: "danger" };
  }
}
