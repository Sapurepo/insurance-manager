import { useSyncExternalStore } from "react";

import { type Book, CorruptBookError } from "./book";
import { createBookFile, DriveAuthError } from "./driveFiles";
import { forgetDriveToken } from "./driveTokenCache";
import { type DriveToken, requestDriveToken } from "./googleToken";
import { DataLossError, mergeBooks } from "./merge";
import { BookSync } from "./sync";

export type BookStatus =
  "idle" | "connecting" | "ready" | "reconnect" | "error";

interface BookState {
  status: BookStatus;
  book: Book | null;
  /** 아직 드라이브에 저장하지 않은 변경이 있다. */
  dirty: boolean;
  saving: boolean;
  savedAt: string | null;
  error: string | null;
}

const SAVE_DELAY_MS = 1000;
const RETRY_MS = 5000;
const TOKEN_MARGIN_MS = 60_000;

const idle: BookState = {
  status: "idle",
  book: null,
  dirty: false,
  saving: false,
  savedAt: null,
  error: null,
};

// 고객 장부는 메모리에만 둔다 — 브라우저 저장소(localStorage 등)에 평문으로 남기지 않는다.
let state = idle;
const listeners = new Set<() => void>();
const set = (patch: Partial<BookState>) => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};

let sync: BookSync | null = null;
let token: DriveToken | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let writable = false;

const message = (e: unknown) =>
  e instanceof Error ? e.message : "알 수 없는 오류가 났어요.";

/**
 * 버튼 클릭에서 부른다(구글 팝업). 다시 연결할 때도 같은 함수 — 저장 못 한 변경은 남겨 둔다.
 * quiet: 화면을 열 때 자동으로 해 보는 연결. 안 되면 오류를 띄우지 않고 연결 버튼을 그대로 보여 준다.
 */
export async function connectDrive(
  clientId: string,
  email: string,
  { quiet = false } = {},
) {
  const reconnecting = state.status === "reconnect";
  set({ status: "connecting", error: null });
  try {
    token = await requestDriveToken(clientId, email);
    if (!reconnecting || !sync) {
      sync = new BookSync(createBookFile(() => token!.value));
      set({ book: await sync.open(), status: "ready", dirty: false });
    } else {
      set({ status: "ready" });
    }
    if (state.dirty) schedule(0);
  } catch (e) {
    // 보관해 둔 토큰이 거절됐을 수 있다 — 지워서 다음 연결은 새로 받게 한다.
    forgetDriveToken();
    if (quiet) return set({ status: "idle", error: null });
    set({ status: reconnecting ? "reconnect" : "error", error: message(e) });
  }
}

/** 만료·정지(읽기 전용)면 장부를 바꾸지 않는다. */
export function setWritable(canWrite: boolean) {
  writable = canWrite;
}

/** 고쳤으면 true. 읽기 전용이거나 연결이 끊겨 못 고쳤으면 false. */
export function editBook(fn: (book: Book, now: string) => Book): boolean {
  if (!writable || !state.book || state.status !== "ready") return false;
  set({ book: fn(state.book, new Date().toISOString()), dirty: true });
  schedule(SAVE_DELAY_MS);
  return true;
}

function schedule(delay: number) {
  clearTimeout(timer);
  timer = setTimeout(() => void flush(), delay);
}

async function flush() {
  if (!sync || !state.book || !state.dirty) return;
  if (state.saving) return schedule(SAVE_DELAY_MS);
  if (!token || token.expiresAt - TOKEN_MARGIN_MS < Date.now()) {
    return set({
      status: "reconnect",
      error: "드라이브 연결 시간이 지났어요. 다시 연결하면 바로 저장돼요.",
    });
  }
  const snapshot = state.book;
  set({ saving: true });
  try {
    const saved = await sync.save(snapshot);
    // 저장하는 동안 더 고쳤으면 그 변경을 합쳐 두고 한 번 더 저장한다.
    const changedMeanwhile = state.book !== snapshot;
    set({
      book: changedMeanwhile ? mergeBooks(state.book!, saved) : saved,
      dirty: changedMeanwhile,
      saving: false,
      savedAt: new Date().toISOString(),
      error: null,
    });
    if (changedMeanwhile) schedule(SAVE_DELAY_MS);
  } catch (e) {
    if (e instanceof DriveAuthError) {
      forgetDriveToken();
      return set({ saving: false, status: "reconnect", error: message(e) });
    }
    // 데이터가 사라질 수 있는 상황이면 멈춘다. 그 밖(네트워크 등)은 편집은 계속 받고 잠시 뒤 다시 저장한다.
    if (e instanceof DataLossError || e instanceof CorruptBookError) {
      return set({
        saving: false,
        status: "error",
        error: `${message(e)} 새로고침하면 드라이브의 최신 장부를 다시 불러와요.`,
      });
    }
    set({ saving: false, error: `${message(e)} 잠시 뒤 다시 저장할게요.` });
    schedule(RETRY_MS);
  }
}

/** 테스트 전용: 모듈 상태 초기화. */
export function resetBookStore() {
  clearTimeout(timer);
  state = idle;
  sync = null;
  token = null;
  writable = false;
}

/**
 * 개발 전용: 드라이브 없이 가짜 장부로 화면을 띄운다(`/preview`). 저장소(sync)가 없어 드라이브에 쓰지 않는다.
 */
export function loadPreviewBook(book: Book) {
  clearTimeout(timer);
  sync = null;
  token = null;
  writable = true;
  set({ ...idle, status: "ready", book });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export const useBookState = () =>
  useSyncExternalStore(
    subscribe,
    () => state,
    () => idle,
  );
