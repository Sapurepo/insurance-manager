import { BOOK_SCHEMA, CorruptBookError, parseBook } from "./book";
import { dueToday } from "./dueToday";

// 3단계 때 저장된 파일 모양: reminders 묶음이 없고, 고객·메모에 createdAt 이 없다.
const OLD_FILE = JSON.stringify({
  schema: BOOK_SCHEMA,
  customers: {
    a: { id: "a", name: "김가나", updatedAt: "2026-12-02T05:00:00.000Z" },
  },
  contracts: {},
  memos: {
    m: {
      id: "m",
      customerId: "a",
      body: "메모",
      updatedAt: "2026-12-02T06:00:00.000Z",
    },
  },
  tombstones: {},
});

describe("parseBook — 예전 형식 파일", () => {
  it("없던 칸을 채워 지금 화면이 그대로 쓸 수 있게 한다", () => {
    const book = parseBook(OLD_FILE);
    expect(book.reminders).toEqual({});
    expect(book.customers.a!.createdAt).toBe("2026-12-02T05:00:00.000Z");
    expect(book.memos.m!.createdAt).toBe("2026-12-02T06:00:00.000Z");
  });

  it("연락 신호 계산이 예전 고객에서 터지지 않는다", () => {
    expect(() => dueToday(parseBook(OLD_FILE), "2027-02-01")).not.toThrow();
    expect(dueToday(parseBook(OLD_FILE), "2027-02-01")[0]).toMatchObject({
      kind: "quiet",
      customerName: "김가나",
    });
  });

  it("레코드가 객체가 아니면 깨진 파일로 본다", () => {
    const broken = JSON.stringify({
      schema: BOOK_SCHEMA,
      customers: { a: "김가나" },
      contracts: {},
      memos: {},
      tombstones: {},
    });
    expect(() => parseBook(broken)).toThrow(CorruptBookError);
  });
});
