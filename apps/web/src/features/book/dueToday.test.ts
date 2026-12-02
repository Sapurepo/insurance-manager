import { type Book, type Contract, type Customer, emptyBook } from "./book";
import { dueMessage, dueToday } from "./dueToday";

const TODAY = "2026-12-02";

const customer = (over: Partial<Customer> = {}): Customer => ({
  id: "c1",
  name: "김가나",
  createdAt: "2026-12-01T00:00:00Z",
  updatedAt: "2026-12-01T00:00:00Z",
  ...over,
});

const contract = (over: Partial<Contract> = {}): Contract => ({
  id: "k1",
  customerId: "c1",
  insurer: "가상손보",
  productName: "가상 건강보험",
  status: "유지",
  monthlyPremium: 50_000,
  coverages: [],
  updatedAt: "2026-12-01T00:00:00Z",
  ...over,
});

const book = (
  c: Customer,
  contracts: Contract[] = [],
  more: Partial<Book> = {},
): Book => ({
  ...emptyBook(),
  customers: { [c.id]: c },
  contracts: Object.fromEntries(contracts.map((k) => [k.id, k])),
  ...more,
});

const kinds = (b: Book) => dueToday(b, TODAY).map((i) => `${i.kind}:${i.dday}`);

describe("오늘 연락할 고객", () => {
  it("가입 2년 1개월 — 30일 전부터 당일까지", () => {
    expect(
      kinds(book(customer(), [contract({ startDate: "2024-12-01" })])),
    ).toEqual(["twoYear:30"]);
    expect(
      kinds(book(customer(), [contract({ startDate: "2024-11-02" })])),
    ).toEqual(["twoYear:0"]);
    expect(
      kinds(book(customer(), [contract({ startDate: "2024-12-02" })])),
    ).toEqual([]);
    expect(
      kinds(book(customer(), [contract({ startDate: "2024-11-01" })])),
    ).toEqual([]);
  });

  it("유지 중이 아닌 계약은 신호를 내지 않는다", () => {
    expect(
      kinds(
        book(customer(), [
          contract({ startDate: "2024-12-01", status: "해지" }),
        ]),
      ),
    ).toEqual([]);
  });

  it("같은 날 끝나는 담보는 한 줄로 묶고, 끝난 담보는 뺀다", () => {
    const items = dueToday(
      book(customer(), [
        contract({
          coverages: [
            { name: "암 진단비", amount: 1, maturityDate: "2026-12-20" },
            { name: "수술비", amount: 1, maturityDate: "2026-12-20" },
            {
              name: "입원일당",
              amount: 1,
              maturityDate: "2026-12-20",
              ended: true,
            },
            { name: "사망", amount: 1, maturityDate: "2027-06-01" },
          ],
        }),
      ]),
      TODAY,
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      kind: "maturity",
      dday: 18,
      detail: "가상손보 가상 건강보험 · 암 진단비 외 1건",
    });
  });

  it("생일 7일 전부터, 상령일(생일+6개월) 30일 전부터", () => {
    expect(kinds(book(customer({ birthDate: "1980-12-09" })))).toEqual([
      "birthday:7",
    ]);
    expect(kinds(book(customer({ birthDate: "1980-12-10" })))).toEqual([]);
    expect(kinds(book(customer({ birthDate: "1980-07-01" })))).toEqual([
      "ageUp:30",
    ]);
  });

  it("알림은 그날부터 뜨고 완료하면 사라진다", () => {
    const reminders = {
      r1: {
        id: "r1",
        customerId: "c1",
        date: "2026-12-01",
        text: "갱신 안내",
        updatedAt: "x",
      },
      r2: {
        id: "r2",
        customerId: "c1",
        date: "2026-12-03",
        text: "내일 것",
        updatedAt: "x",
      },
      r3: {
        id: "r3",
        customerId: "c1",
        date: "2026-11-30",
        text: "끝낸 것",
        done: true,
        updatedAt: "x",
      },
    };
    expect(
      dueToday(book(customer(), [], { reminders }), TODAY).map((i) => i.detail),
    ).toEqual(["갱신 안내"]);
  });

  it("30일 넘게 연락이 없으면 뜨고, 처리하면 다시 뜨지 않는다", () => {
    const quiet = customer({ lastContactAt: "2026-11-02" });
    const [item] = dueToday(book(quiet), TODAY);
    expect(item).toMatchObject({ kind: "quiet", detail: "30일째" });
    expect(
      dueToday(book(customer({ lastContactAt: "2026-11-03" })), TODAY),
    ).toEqual([]);
    expect(
      dueToday(book({ ...quiet, handled: { [item!.key]: TODAY } }), TODAY),
    ).toEqual([]);
  });

  it("급한 순으로 정렬한다", () => {
    const b = book(customer({ birthDate: "1980-12-05" }), [
      contract({ startDate: "2024-11-20" }),
    ]);
    expect(kinds(b)).toEqual(["birthday:3", "twoYear:18"]);
  });
});

describe("연락 멘트", () => {
  it("이름·날짜·보험명이 들어가고 단정·압박 표현은 없다", () => {
    const [item] = dueToday(
      book(customer(), [contract({ startDate: "2024-11-20" })]),
      TODAY,
    );
    const text = dueMessage(item!, "홍길동 설계사");
    expect(text).toContain("김가나 님");
    expect(text).toContain("12월 20일");
    expect(text).toContain("가상손보 가상 건강보험");
    expect(text).not.toMatch(/거절|마감 임박|서둘러|보장됩니다|지금 가입/);
  });
});
