import {
  addMemo,
  addReminder,
  markHandled,
  removeCustomer,
  removeRecord,
  saveContract,
  saveCustomer,
  setRemodel,
} from "./actions";
import { emptyBook } from "./book";
import { dueToday } from "./dueToday";
import { assertNoLoss } from "./merge";

const NOW = "2026-12-02T01:00:00Z";
const LATER = "2026-12-02T02:00:00Z";

const seeded = () => {
  let book = saveCustomer(
    emptyBook(),
    "c1",
    { name: "  김가나 ", birthDate: "1980-12-05" },
    NOW,
  );
  book = saveCustomer(book, "c2", { name: "이다라" }, NOW);
  book = saveContract(
    book,
    "k1",
    {
      customerId: "c1",
      insurer: "가상손보",
      productName: "가상 건강보험",
      status: "유지",
      monthlyPremium: 50_000,
      coverages: [],
    },
    NOW,
  );
  book = addMemo(book, "m1", "c1", " 메모 ", NOW);
  return addReminder(book, "r1", "c1", "2026-12-01", "갱신 안내", NOW);
};

describe("장부 편집", () => {
  it("고객을 만들 때 이름 공백을 지우고 만든 시각을 남기며, 고칠 때 만든 시각·연락 기록은 지킨다", () => {
    const book = seeded();
    expect(book.customers.c1).toMatchObject({
      name: "김가나",
      createdAt: NOW,
      updatedAt: NOW,
    });
    const touched = {
      ...book,
      customers: {
        ...book.customers,
        c1: { ...book.customers.c1!, lastContactAt: "2026-12-01" },
      },
    };
    const edited = saveCustomer(
      touched,
      "c1",
      { name: "김가나", phone: "010-0000-0000" },
      LATER,
    );
    expect(edited.customers.c1).toMatchObject({
      phone: "010-0000-0000",
      createdAt: NOW,
      updatedAt: LATER,
      lastContactAt: "2026-12-01",
    });
  });

  it("고객을 지우면 계약·메모·알림도 지우고 지운 기록을 남긴다 — 저장 안전 검사도 통과", () => {
    const book = seeded();
    const next = removeCustomer(book, "c1", LATER);
    expect(Object.keys(next.customers)).toEqual(["c2"]);
    expect([next.contracts, next.memos, next.reminders]).toEqual([{}, {}, {}]);
    expect(Object.keys(next.tombstones).sort()).toEqual([
      "c1",
      "k1",
      "m1",
      "r1",
    ]);
    expect(() => assertNoLoss(book, next)).not.toThrow();
  });

  it("계약 하나만 지워도 지운 기록이 남는다", () => {
    const book = seeded();
    const next = removeRecord(book, "contracts", "k1", LATER);
    expect(next.contracts).toEqual({});
    expect(next.tombstones.k1).toBe(LATER);
    expect(() => assertNoLoss(book, next)).not.toThrow();
  });

  it("리모델링 해지 표시를 켜고 끈다", () => {
    const on = setRemodel(seeded(), "k1", true, LATER);
    expect(on.contracts.k1).toMatchObject({
      remodel: "해지",
      updatedAt: LATER,
    });
    expect(
      setRemodel(on, "k1", false, LATER).contracts.k1!.remodel,
    ).toBeUndefined();
  });

  it("연락 신호를 처리하면 다시 뜨지 않고, 알림은 완료되며, 마지막 연락일이 오늘이 된다", () => {
    const today = "2026-12-02";
    const book = seeded();
    const before = dueToday(book, today);
    expect(before.map((i) => i.kind).sort()).toEqual(["birthday", "reminder"]);
    const next = before.reduce(
      (b, item) => markHandled(b, item, today, LATER),
      book,
    );
    expect(dueToday(next, today)).toEqual([]);
    expect(next.reminders.r1!.done).toBe(true);
    expect(next.customers.c1!.lastContactAt).toBe(today);
  });
});
