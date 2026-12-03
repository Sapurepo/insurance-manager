import type { DriveToken } from "./googleToken";

// 드라이브 토큰(1시간짜리)을 탭이 열려 있는 동안만 보관한다 — 새로고침할 때마다 다시 연결하지 않게.
// sessionStorage 라 탭을 닫으면 사라지고 다른 탭과 나누지 않는다. 서버로는 보내지 않는다(BYOD).
// 고객 장부는 여기에 두지 않는다(메모리에만).
const KEY = "driveToken";
const MARGIN_MS = 60_000;

/** 같은 계정의, 아직 쓸 수 있는 토큰이 있으면 돌려준다. */
export function cachedDriveToken(email: string, now = Date.now()) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as
      (DriveToken & { email: string }) | null;
    if (saved?.email === email && saved.expiresAt - MARGIN_MS > now)
      return { value: saved.value, expiresAt: saved.expiresAt };
  } catch {
    // 저장소를 못 쓰거나 값이 깨졌으면 없는 것으로 본다.
  }
  return null;
}

export function rememberDriveToken(email: string, token: DriveToken) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...token, email }));
  } catch {
    // 못 넣어도 이번 연결은 그대로 쓴다.
  }
}

/** 로그아웃했거나 드라이브가 토큰을 거절했을 때 지운다. */
export function forgetDriveToken() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // 지울 것이 없다.
  }
}
