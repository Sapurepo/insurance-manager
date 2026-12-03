import { type Book, type Customer, emptyBook } from "./book";
import { DataLossError } from "./merge";
import { type BookFile, BookSync } from "./sync";

/** 메모리 속 드라이브 파일 하나. 여러 BookSync(기기)가 같이 쓴다. */
function fakeDrive(initial: string | null = null) {
  const state = {
    text: initial,
    version: initial === null ? 0 : 1,
    backups: 0,
    writes: 0,
  };
  const file: BookFile = {
    read: async () => ({
      text: state.text,
      version: state.text === null ? null : String(state.version),
    }),
    version: async () => (state.text === null ? null : String(state.version)),
    write: async (text) => {
      state.text = text;
      state.version += 1;
      state.writes += 1;
      return String(state.version);
    },
    backupDaily: async () => void (state.backups += 1),
  };
  return { file, state };
}

const withCustomer = (
  book: Book,
  id: string,
  name: string,
  updatedAt: string,
): Book => ({
  ...book,
  customers: {
    ...book.customers,
    [id]: { id, name, createdAt: updatedAt, updatedAt } satisfies Customer,
  },
});

describe("BookSync", () => {
  it("파일이 없으면 빈 장부로 시작하고, 첫 저장에는 백업하지 않는다", async () => {
    const { file, state } = fakeDrive();
    const sync = new BookSync(file);
    expect(await sync.open()).toEqual(emptyBook());
    await sync.save(
      withCustomer(emptyBook(), "a", "김가나", "2026-12-02T01:00:00Z"),
    );
    expect(state.backups).toBe(0);
    expect(JSON.parse(state.text!).customers.a.name).toBe("김가나");
  });

  it("두 기기가 각자 추가해도 둘 다 남는다(늦게 저장한 쪽이 합쳐서 저장)", async () => {
    const { file, state } = fakeDrive(JSON.stringify(emptyBook()));
    const phone = new BookSync(file);
    const laptop = new BookSync(file);
    const p = await phone.open();
    const l = await laptop.open();

    await phone.save(
      withCustomer(p, "a", "폰에서 추가", "2026-12-02T01:00:00Z"),
    );
    const saved = await laptop.save(
      withCustomer(l, "b", "노트북에서 추가", "2026-12-02T01:01:00Z"),
    );

    expect(Object.keys(saved.customers).sort()).toEqual(["a", "b"]);
    expect(Object.keys(JSON.parse(state.text!).customers).sort()).toEqual([
      "a",
      "b",
    ]);
    expect(state.backups).toBe(2);
  });

  it("다른 기기에서 지운 고객을 옛 화면이 저장하며 되살리지 않는다", async () => {
    const start = withCustomer(
      emptyBook(),
      "a",
      "김가나",
      "2026-12-02T01:00:00Z",
    );
    const { file, state } = fakeDrive(JSON.stringify(start));
    const phone = new BookSync(file);
    const laptop = new BookSync(file);
    const p = await phone.open();
    const l = await laptop.open();

    const { a: _a, ...rest } = p.customers;
    void _a;
    await phone.save({
      ...p,
      customers: rest,
      tombstones: { a: "2026-12-02T02:00:00Z" },
    });
    await laptop.save(withCustomer(l, "b", "이다라", "2026-12-02T03:00:00Z"));

    const final = JSON.parse(state.text!) as Book;
    expect(final.customers.a).toBeUndefined();
    expect(final.customers.b?.name).toBe("이다라");
  });

  it("말없이 고객이 사라지는 저장은 막고, 드라이브 파일은 그대로 둔다", async () => {
    const start = withCustomer(
      emptyBook(),
      "a",
      "김가나",
      "2026-12-02T01:00:00Z",
    );
    const { file, state } = fakeDrive(JSON.stringify(start));
    const sync = new BookSync(file);
    await sync.open();
    await expect(sync.save(emptyBook())).rejects.toThrow(DataLossError);
    expect(state.writes).toBe(0);
    expect(JSON.parse(state.text!).customers.a.name).toBe("김가나");
  });

  it("드라이브 파일이 깨져 있으면 열지 않는다(빈 장부로 덮어쓰기 방지)", async () => {
    const { file, state } = fakeDrive("{ 깨진 파일");
    await expect(new BookSync(file).open()).rejects.toThrow(
      "덮어쓰지 않았어요",
    );
    expect(state.writes).toBe(0);
  });
});
