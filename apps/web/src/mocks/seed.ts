// MSW 가짜 서버의 in-memory 데이터 스토어.
// 핸들러가 이 객체를 읽고/변형하므로 페이지 새로고침 전까지 상태가 유지된다.
// 실제 도메인 데이터로 교체해 나가는 출발점이다.

import type { Greeting } from "@/features/greeting/types";

export const db = {
  greeting: {
    message: "스캐폴드가 정상 동작합니다. 👋",
    at: new Date(0).toISOString(),
  } satisfies Greeting,
};
