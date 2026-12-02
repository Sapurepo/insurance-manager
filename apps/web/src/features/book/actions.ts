import type { Book } from "./book";

/** 장부를 바꾸는 순수 함수. now·id 는 바깥에서 넣어 테스트가 결정적이다. */
export function addCustomer(
  book: Book,
  name: string,
  now: string,
  id: string,
): Book {
  return {
    ...book,
    customers: {
      ...book.customers,
      [id]: { id, name: name.trim(), updatedAt: now },
    },
  };
}

/** 고객을 지우면 그 고객의 계약·메모도 함께 지우고, 모두 지운 기록을 남긴다. */
export function removeCustomer(book: Book, id: string, now: string): Book {
  const ids = [
    id,
    ...Object.values(book.contracts)
      .filter((c) => c.customerId === id)
      .map((c) => c.id),
    ...Object.values(book.memos)
      .filter((m) => m.customerId === id)
      .map((m) => m.id),
  ];
  const drop = <T>(rec: Record<string, T>) =>
    Object.fromEntries(
      Object.entries(rec).filter(([key]) => !ids.includes(key)),
    );
  return {
    ...book,
    customers: drop(book.customers),
    contracts: drop(book.contracts),
    memos: drop(book.memos),
    tombstones: {
      ...book.tombstones,
      ...Object.fromEntries(ids.map((x) => [x, now])),
    },
  };
}
