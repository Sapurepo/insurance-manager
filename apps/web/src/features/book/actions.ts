import type { Book, Contract, Customer, Memo, Reminder } from "./book";
import type { DueItem } from "./dueToday";

// 장부를 바꾸는 순수 함수들. now·id 는 바깥에서 넣어 테스트가 결정적이다.

export type CustomerInput = Pick<
  Customer,
  "name" | "phone" | "birthDate" | "gender" | "note"
>;

/** id 가 있으면 고치고 없으면 만든다. 연락 기록 같은 다른 칸은 그대로 둔다. */
export function saveCustomer(
  book: Book,
  id: string,
  input: CustomerInput,
  now: string,
): Book {
  const prev = book.customers[id];
  return {
    ...book,
    customers: {
      ...book.customers,
      [id]: {
        ...prev,
        ...input,
        id,
        name: input.name.trim(),
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      },
    },
  };
}

export type ContractInput = Omit<Contract, "id" | "updatedAt">;

export function saveContract(
  book: Book,
  id: string,
  input: ContractInput,
  now: string,
): Book {
  return {
    ...book,
    contracts: { ...book.contracts, [id]: { ...input, id, updatedAt: now } },
  };
}

const without = <T>(rec: Record<string, T>, ids: string[]) =>
  Object.fromEntries(Object.entries(rec).filter(([key]) => !ids.includes(key)));

const buried = (book: Book, ids: string[], now: string) => ({
  ...book.tombstones,
  ...Object.fromEntries(ids.map((x) => [x, now])),
});

/** 고객을 지우면 그 고객의 계약·메모·알림도 함께 지우고, 모두 지운 기록을 남긴다. */
export function removeCustomer(book: Book, id: string, now: string): Book {
  const owned = (rec: Record<string, { id: string; customerId: string }>) =>
    Object.values(rec)
      .filter((r) => r.customerId === id)
      .map((r) => r.id);
  const ids = [
    id,
    ...owned(book.contracts),
    ...owned(book.memos),
    ...owned(book.reminders),
  ];
  return {
    ...book,
    customers: without(book.customers, ids),
    contracts: without(book.contracts, ids),
    memos: without(book.memos, ids),
    reminders: without(book.reminders, ids),
    tombstones: buried(book, ids, now),
  };
}

export function removeRecord(
  book: Book,
  collection: "contracts" | "memos" | "reminders",
  id: string,
  now: string,
): Book {
  const rest = without<Contract | Memo | Reminder>(book[collection], [id]);
  return { ...book, [collection]: rest, tombstones: buried(book, [id], now) };
}

export function addMemo(
  book: Book,
  id: string,
  customerId: string,
  body: string,
  now: string,
): Book {
  const memo: Memo = {
    id,
    customerId,
    body: body.trim(),
    createdAt: now,
    updatedAt: now,
  };
  return { ...book, memos: { ...book.memos, [id]: memo } };
}

export function addReminder(
  book: Book,
  id: string,
  customerId: string,
  date: string,
  text: string,
  now: string,
): Book {
  const reminder: Reminder = {
    id,
    customerId,
    date,
    text: text.trim(),
    updatedAt: now,
  };
  return { ...book, reminders: { ...book.reminders, [id]: reminder } };
}

/** 유지 중인 계약을 리모델링 비교에서 해지로 볼지 표시한다. */
export function setRemodel(
  book: Book,
  contractId: string,
  drop: boolean,
  now: string,
): Book {
  const contract = book.contracts[contractId];
  if (!contract) return book;
  const next: Contract = {
    ...contract,
    remodel: drop ? "해지" : undefined,
    updatedAt: now,
  };
  return { ...book, contracts: { ...book.contracts, [contractId]: next } };
}

/** 연락 신호를 처리했다고 적는다 — 그 신호는 다시 뜨지 않고, 마지막 연락일이 오늘이 된다. 알림이면 완료로. */
export function markHandled(
  book: Book,
  item: DueItem,
  today: string,
  now: string,
): Book {
  const customer = book.customers[item.customerId];
  if (!customer) return book;
  const reminder = item.reminderId
    ? book.reminders[item.reminderId]
    : undefined;
  return {
    ...book,
    customers: {
      ...book.customers,
      [customer.id]: {
        ...customer,
        lastContactAt: today,
        handled: { ...customer.handled, [item.key]: today },
        updatedAt: now,
      },
    },
    reminders: reminder
      ? {
          ...book.reminders,
          [reminder.id]: { ...reminder, done: true, updatedAt: now },
        }
      : book.reminders,
  };
}
