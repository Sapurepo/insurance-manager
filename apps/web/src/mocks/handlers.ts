import { delay, http, HttpResponse } from "msw";

import { API_BASE_URL } from "@/lib/apiConfig";
import { db } from "./seed";

const url = (path: string) => `${API_BASE_URL}${path}`;

const LATENCY_MS = 300;

// 백엔드 없이 화면만 볼 때 쓰는 가짜 응답. 로그인 왕복(구글)은 흉내 내지 않는다.
export const handlers = [
  http.get(url("/me"), async () => {
    await delay(LATENCY_MS);
    return HttpResponse.json(db.me);
  }),
  http.get(url("/billing"), async () => {
    await delay(LATENCY_MS);
    return HttpResponse.json(db.billing);
  }),
];
