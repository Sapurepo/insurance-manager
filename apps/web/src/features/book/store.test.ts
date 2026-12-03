import { act, renderHook } from "@testing-library/react";

import { type Book, emptyBook } from "./book";
import { saveCustomer } from "./actions";
import { DriveAuthError } from "./driveFiles";
import {
  connectDrive,
  editBook,
  resetBookStore,
  setWritable,
  useBookState,
} from "./store";
import type { BookFile } from "./sync";

const drive = vi.hoisted(() => ({
  text: null as string | null,
  version: 0,
  writes: [] as string[],
  failNext: null as Error | null,
  pause: null as Promise<void> | null,
}));

vi.mock("./googleToken", () => ({
  requestDriveToken: vi.fn(async () => ({
    value: "t",
    expiresAt: Date.now() + 3600_000,
  })),
}));

vi.mock("./driveFiles", async (orig) => ({
  ...(await orig<typeof import("./driveFiles")>()),
  createBookFile: (): BookFile => ({
    read: async () => ({
      text: drive.text,
      version: drive.text ? String(drive.version) : null,
    }),
    version: async () => (drive.text ? String(drive.version) : null),
    write: async (text) => {
      if (drive.pause) await drive.pause;
      if (drive.failNext) {
        const e = drive.failNext;
        drive.failNext = null;
        throw e;
      }
      drive.text = text;
      drive.version += 1;
      drive.writes.push(text);
      return String(drive.version);
    },
    backupDaily: async () => {},
  }),
}));

const saved = () => JSON.parse(drive.text!) as Book;
const names = (b: Book) =>
  Object.values(b.customers)
    .map((c) => c.name)
    .sort();

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  resetBookStore();
  Object.assign(drive, {
    text: null,
    version: 0,
    writes: [],
    failNext: null,
    pause: null,
  });
});
afterEach(() => vi.useRealTimers());

async function connected(canWrite = true) {
  const hook = renderHook(() => useBookState());
  setWritable(canWrite);
  await act(() => connectDrive("client", "planner@example.com"));
  return hook;
}

const add = (name: string, id: string) =>
  editBook((b, now) => saveCustomer(b, id, { name }, now));

describe("장부 저장소", () => {
  it("고치면 1초 뒤 드라이브에 저장한다", async () => {
    const { result } = await connected();
    act(() => add("김가나", "a"));
    expect(result.current.dirty).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(names(saved())).toEqual(["김가나"]);
    expect(result.current).toMatchObject({ dirty: false, saving: false });
  });

  it("읽기 전용(만료·정지)이면 고치지도 저장하지도 않는다", async () => {
    const { result } = await connected(false);
    act(() => add("김가나", "a"));
    await act(() => vi.advanceTimersByTimeAsync(5000));
    expect(result.current.book!.customers).toEqual({});
    expect(drive.writes).toHaveLength(0);
  });

  it("저장하는 동안 더 고친 내용은 잃지 않고 이어서 저장한다", async () => {
    const { result } = await connected();
    let release!: () => void;
    drive.pause = new Promise((r) => (release = r));
    act(() => add("김가나", "a"));
    await act(() => vi.advanceTimersByTimeAsync(1000)); // 첫 저장이 쓰기에서 멈춰 있음
    act(() => add("이다라", "b"));
    drive.pause = null;
    await act(async () => release());
    expect(names(result.current.book!)).toEqual(["김가나", "이다라"]);
    expect(result.current.dirty).toBe(true);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(names(saved())).toEqual(["김가나", "이다라"]);
  });

  it("일시 오류면 편집은 계속 받고 5초 뒤 다시 저장한다", async () => {
    const { result } = await connected();
    drive.failNext = new Error("드라이브 요청이 실패했어요(503).");
    act(() => add("김가나", "a"));
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(result.current).toMatchObject({ status: "ready", dirty: true });
    expect(result.current.error).toContain("다시 저장할게요");
    await act(() => vi.advanceTimersByTimeAsync(4999));
    expect(drive.text).toBeNull();
    await act(() => vi.advanceTimersByTimeAsync(1));
    expect(names(saved())).toEqual(["김가나"]);
    expect(result.current).toMatchObject({ dirty: false, error: null });
  });

  it("토큰이 끊기면 다시 연결을 요청하고, 다시 연결하면 남은 변경을 저장한다", async () => {
    const { result } = await connected();
    drive.failNext = new DriveAuthError();
    act(() => add("김가나", "a"));
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(result.current.status).toBe("reconnect");
    await act(() => connectDrive("client", "planner@example.com"));
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(names(saved())).toEqual(["김가나"]);
  });

  it("자동 연결이 안 되면 오류 없이 연결 버튼 상태로 남고, 직접 누른 연결은 이유를 알려 준다", async () => {
    const { requestDriveToken } = await import("./googleToken");
    const hook = renderHook(() => useBookState());
    vi.mocked(requestDriveToken).mockRejectedValueOnce(
      new Error("드라이브 연결 창이 닫혔어요."),
    );
    await act(() =>
      connectDrive("client", "planner@example.com", { quiet: true }),
    );
    expect(hook.result.current).toMatchObject({ status: "idle", error: null });

    vi.mocked(requestDriveToken).mockRejectedValueOnce(
      new Error("드라이브 연결 창이 닫혔어요."),
    );
    await act(() => connectDrive("client", "planner@example.com"));
    expect(hook.result.current).toMatchObject({
      status: "error",
      error: "드라이브 연결 창이 닫혔어요.",
    });
  });

  it("드라이브에서 기록이 사라지는 저장이면 멈춘다", async () => {
    drive.text = JSON.stringify(
      saveCustomer(
        emptyBook(),
        "a",
        { name: "김가나" },
        "2026-12-01T00:00:00Z",
      ),
    );
    drive.version = 1;
    const { result } = await connected();
    // 지운 기록(tombstone) 없이 고객이 사라진 장부 — 버그나 깨진 편집을 흉내 낸다.
    act(() => editBook(() => ({ ...emptyBook() })));
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(result.current.status).toBe("error");
    expect(drive.writes).toHaveLength(0);
    expect(names(saved())).toEqual(["김가나"]);
  });
});
