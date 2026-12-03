import { toast } from "@insurance/ui";

import type { Book } from "./book";
import { editBook, useBookState } from "./store";

/** BookGate 안쪽 화면에서 쓴다 — 장부가 열려 있다고 보고 꺼낸다. */
export function useBook(): Book {
  return useBookState().book!;
}

/** 장부를 고친다. 읽기 전용이거나 연결이 끊겨 못 고치면 알려 주고 false 를 돌려준다. */
export function edit(fn: (book: Book, now: string) => Book) {
  const done = editBook(fn);
  if (!done)
    toast.warning(
      "지금은 고칠 수 없어요. 이용 상태나 드라이브 연결을 확인해 주세요.",
    );
  return done;
}

export const newId = () => crypto.randomUUID();
