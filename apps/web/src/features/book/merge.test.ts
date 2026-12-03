import { type Book, type Customer, emptyBook } from "./book";
import { assertNoLoss, DataLossError, mergeBooks } from "./merge";

const customer = (id: string, name: string, updatedAt: string): Customer => ({
  id,
  name,
  createdAt: updatedAt,
  updatedAt,
});

const book = (
  customers: Customer[],
  tombstones: Record<string, string> = {},
): Book => ({
  ...emptyBook(),
  customers: Object.fromEntries(customers.map((c) => [c.id, c])),
  tombstones,
});

describe("mergeBooks", () => {
  it("서로 다른 기기에서 추가한 고객은 둘 다 남는다", () => {
    const merged = mergeBooks(
      book([customer("a", "김가나", "2026-12-02T01:00:00Z")]),
      book([customer("b", "이다라", "2026-12-02T01:05:00Z")]),
    );
    expect(Object.keys(merged.customers).sort()).toEqual(["a", "b"]);
  });

  it("같은 고객은 나중에 고친 쪽이 이긴다(양방향)", () => {
    const older = customer("a", "옛 이름", "2026-12-02T01:00:00Z");
    const newer = customer("a", "새 이름", "2026-12-02T02:00:00Z");
    expect(mergeBooks(book([newer]), book([older])).customers.a!.name).toBe(
      "새 이름",
    );
    expect(mergeBooks(book([older]), book([newer])).customers.a!.name).toBe(
      "새 이름",
    );
  });

  it("다른 기기에서 지운 고객을 옛 사본이 되살리지 못한다", () => {
    const stale = book([customer("a", "김가나", "2026-12-02T01:00:00Z")]);
    const deleted = book([], { a: "2026-12-02T03:00:00Z" });
    expect(mergeBooks(stale, deleted).customers.a).toBeUndefined();
    expect(mergeBooks(deleted, stale).customers.a).toBeUndefined();
  });

  it("지운 뒤에 다시 고친 기록은 살아남는다", () => {
    const merged = mergeBooks(
      book([customer("a", "다시 씀", "2026-12-02T04:00:00Z")]),
      book([], { a: "2026-12-02T03:00:00Z" }),
    );
    expect(merged.customers.a!.name).toBe("다시 씀");
  });

  it("지운 기록은 더 늦은 시각으로 합친다", () => {
    const merged = mergeBooks(
      book([], { a: "2026-12-02T01:00:00Z" }),
      book([], { a: "2026-12-02T05:00:00Z" }),
    );
    expect(merged.tombstones.a).toBe("2026-12-02T05:00:00Z");
  });
});

describe("assertNoLoss", () => {
  const remote = book([
    customer("a", "김가나", "2026-12-02T01:00:00Z"),
    customer("b", "이다라", "2026-12-02T01:00:00Z"),
  ]);

  it("남아 있거나 지운 기록이 있으면 통과", () => {
    expect(() =>
      assertNoLoss(
        remote,
        book([customer("a", "김가나", "x")], { b: "2026-12-02T02:00:00Z" }),
      ),
    ).not.toThrow();
  });

  it("말없이 사라진 기록이 있으면 저장을 막는다", () => {
    expect(() => assertNoLoss(remote, book([]))).toThrow(DataLossError);
  });
});
