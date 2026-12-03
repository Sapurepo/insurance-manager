import { emptyBook } from "./book";
import {
  importSheet,
  SHEET_COLUMNS,
  SheetFormatError,
  sheetDate,
  sheetMoney,
  sheetTemplateCsv,
} from "./sheetImport";
import { parseDelimited } from "@insurance/domain/tabular";

const NOW = "2026-12-02T05:00:00Z";
const ids = () => {
  let n = 0;
  return () => `id${++n}`;
};

const HEADER = [...SHEET_COLUMNS];
const row = (over: Partial<Record<(typeof SHEET_COLUMNS)[number], unknown>>) =>
  HEADER.map((h) => over[h] ?? "");

const base = {
  고객명: "김가나",
  생년월일: "1985-03-04",
  성별: "남",
  연락처: "010-0000-0000",
  보험사: "가상손보",
  상품명: "가상 건강보험",
  상태: "유지",
  월보험료: 87000,
  계약일: "2024-11-20",
};

describe("칸 값 읽기", () => {
  it.each([
    [new Date(Date.UTC(2024, 10, 20)), "2024-11-20"],
    ["2024.11.20", "2024-11-20"],
    ["2024/1/5", "2024-01-05"],
    ["20241120", "2024-11-20"],
    [45616, "2024-11-20"],
    ["9999-12-31", undefined],
    ["모름", undefined],
    ["", undefined],
  ])("날짜 %s → %s", (v, expected) => expect(sheetDate(v)).toBe(expected));

  it.each([
    [87000, 87_000],
    ["50,000원", 50_000],
    ["3000만원", 30_000_000],
    ["1억 5000만", 150_000_000],
    ["0.5만", 5_000],
    ["", 0],
    ["없음", 0],
  ])("금액 %s → %d", (v, expected) => expect(sheetMoney(v)).toBe(expected));
});

describe("엑셀 자료 가져오기", () => {
  const rows = [
    HEADER,
    row({
      ...base,
      담보명: "일반암 진단비",
      가입금액: "3000만원",
      담보만기: "2044-11-20",
    }),
    row({ ...base, 담보명: "질병 수술비", 가입금액: 300000 }),
    row({
      고객명: "이다라",
      보험사: "가상생명",
      상품명: "가상 종신",
      상태: "소멸",
      담보명: "주계약",
      가입금액: "5000만",
    }),
  ];

  it("고객·계약으로 묶고 담보를 넣는다", () => {
    const { book, summary } = importSheet(emptyBook(), rows, NOW, ids());
    expect(summary).toEqual({
      customers: 2,
      contracts: 2,
      coverages: 3,
      skipped: [],
    });
    const kim = Object.values(book.customers).find((c) => c.name === "김가나")!;
    expect(kim).toMatchObject({
      birthDate: "1985-03-04",
      gender: "M",
      phone: "010-0000-0000",
      createdAt: NOW,
    });
    const contract = Object.values(book.contracts).find(
      (k) => k.customerId === kim.id,
    )!;
    expect(contract).toMatchObject({
      insurer: "가상손보",
      status: "유지",
      monthlyPremium: 87_000,
      startDate: "2024-11-20",
      source: "sheet",
    });
    expect(contract.coverages).toEqual([
      { name: "일반암 진단비", amount: 30_000_000, maturityDate: "2044-11-20" },
      { name: "질병 수술비", amount: 300_000, maturityDate: undefined },
    ]);
  });

  it("해지·소멸 계약의 담보는 끝난 것으로 표시한다", () => {
    const { book } = importSheet(emptyBook(), rows, NOW, ids());
    const lapsed = Object.values(book.contracts).find(
      (k) => k.productName === "가상 종신",
    )!;
    expect(lapsed.status).toBe("해지");
    expect(lapsed.coverages[0]!.ended).toBe(true);
  });

  it("다시 가져와도 늘지 않고, 연락 기록·리모델링 표시·직접 고친 담보·지운 담보는 지킨다", () => {
    const first = importSheet(emptyBook(), rows, NOW, ids()).book;
    const kim = Object.values(first.customers).find(
      (c) => c.name === "김가나",
    )!;
    const k = Object.values(first.contracts).find(
      (c) => c.customerId === kim.id,
    )!;
    const edited = {
      ...first,
      customers: {
        ...first.customers,
        [kim.id]: { ...kim, lastContactAt: "2026-12-01" },
      },
      contracts: {
        ...first.contracts,
        [k.id]: {
          ...k,
          remodel: "해지" as const,
          removedCoverages: ["질병 수술비"],
          coverages: [
            { ...k.coverages[0]!, amount: 50_000_000, edited: true },
            { name: "직접 넣은 보장", amount: 1_000_000, edited: true },
          ],
        },
      },
    };
    const again = importSheet(edited, rows, "2026-12-03T00:00:00Z", ids()).book;
    expect(Object.keys(again.customers)).toHaveLength(2);
    expect(Object.keys(again.contracts)).toHaveLength(2);
    expect(again.customers[kim.id]).toMatchObject({
      lastContactAt: "2026-12-01",
      createdAt: NOW,
    });
    const after = again.contracts[k.id]!;
    expect(after.remodel).toBe("해지");
    expect(after.coverages.map((c) => `${c.name}:${c.amount}`).sort()).toEqual([
      "일반암 진단비:50000000",
      "직접 넣은 보장:1000000",
    ]);
  });

  it("자료에서 빠진 담보는 다시 가져올 때 사라진다(직접 고친 것은 남음)", () => {
    const first = importSheet(emptyBook(), rows, NOW, ids()).book;
    const again = importSheet(first, [HEADER, rows[1]!], NOW, ids()).book;
    const k = Object.values(again.contracts).find(
      (c) => c.productName === "가상 건강보험",
    )!;
    expect(k.coverages.map((c) => c.name)).toEqual(["일반암 진단비"]);
  });

  it("비슷한 머리글과 제목 줄, 열 순서가 달라도 읽는다", () => {
    const { summary, book } = importSheet(
      emptyBook(),
      [
        ["2026년 12월 고객 계약 현황"],
        [
          "보험회사",
          "이름",
          "보험명",
          "월납보험료(원)",
          "특약명",
          "보장금액",
          "가입일",
        ],
        [
          "가상손보",
          "김가나",
          "가상 건강보험",
          "87,000",
          "일반암 진단비",
          "3000만",
          "2024.11.20",
        ],
      ],
      NOW,
      ids(),
    );
    expect(summary).toMatchObject({ customers: 1, contracts: 1, coverages: 1 });
    expect(Object.values(book.contracts)[0]).toMatchObject({
      monthlyPremium: 87_000,
      startDate: "2024-11-20",
    });
  });

  it("고객명이 없거나 보험사·상품명이 한쪽만 있는 행은 건너뛰고 행 번호를 알려 준다", () => {
    const { summary } = importSheet(
      emptyBook(),
      [
        HEADER,
        row({ 보험사: "가상손보", 상품명: "x" }),
        row({ 고객명: "김가나", 보험사: "가상손보" }),
        row({ 고객명: "이다라" }),
      ],
      NOW,
      ids(),
    );
    expect(summary.skipped).toEqual([
      { row: 2, reason: "고객명이 비어 있어요" },
      { row: 3, reason: "보험사와 상품명이 둘 다 있어야 해요" },
    ]);
    expect(summary).toMatchObject({ customers: 2, contracts: 0 });
  });

  it("xlsx 를 읽으면 오는 값 모양(날짜 객체·숫자·빈 칸 null) 그대로 받는다", () => {
    // read-excel-file 이 실제 .xlsx 에서 돌려준 모양을 그대로 옮겼다.
    const d = (y: number, m: number, day: number) =>
      new Date(Date.UTC(y, m - 1, day));
    const { book, summary } = importSheet(
      emptyBook(),
      [
        HEADER,
        [
          "김가나",
          d(1985, 3, 4),
          "남",
          "010-0000-0000",
          "가상손보",
          "가상 건강보험",
          "유지",
          87000,
          d(2024, 11, 20),
          null,
          "일반암 진단비",
          30000000,
          d(2044, 11, 20),
        ],
        [
          "김가나",
          d(1985, 3, 4),
          "남",
          "010-0000-0000",
          "가상손보",
          "가상 건강보험",
          "유지",
          87000,
          d(2024, 11, 20),
          null,
          "질병 수술비",
          "30만원",
          null,
        ],
      ],
      NOW,
      ids(),
    );
    expect(summary).toEqual({
      customers: 1,
      contracts: 1,
      coverages: 2,
      skipped: [],
    });
    expect(Object.values(book.customers)[0]).toMatchObject({
      birthDate: "1985-03-04",
    });
    expect(Object.values(book.contracts)[0]).toMatchObject({
      startDate: "2024-11-20",
      maturityDate: undefined,
      monthlyPremium: 87_000,
      coverages: [
        {
          name: "일반암 진단비",
          amount: 30_000_000,
          maturityDate: "2044-11-20",
        },
        { name: "질병 수술비", amount: 300_000, maturityDate: undefined },
      ],
    });
  });

  it("머리글이 없으면 장부를 건드리지 않고 알린다", () => {
    expect(() =>
      importSheet(emptyBook(), [["김가나", "가상손보"]], NOW, ids()),
    ).toThrow(SheetFormatError);
  });

  it("내려받는 양식을 그대로 다시 올릴 수 있다", () => {
    const { summary } = importSheet(
      emptyBook(),
      parseDelimited(sheetTemplateCsv()),
      NOW,
      ids(),
    );
    expect(summary).toEqual({
      customers: 1,
      contracts: 1,
      coverages: 1,
      skipped: [],
    });
  });
});

describe("붙여넣은 글·CSV 읽기", () => {
  it("엑셀에서 복사한 탭 구분 글", () => {
    expect(parseDelimited("고객명\t보험사\r\n김가나\t가상손보\r\n")).toEqual([
      ["고객명", "보험사"],
      ["김가나", "가상손보"],
    ]);
  });

  it("CSV 의 따옴표 칸(쉼표·줄바꿈·따옴표)과 BOM, 빈 줄", () => {
    expect(
      parseDelimited('﻿이름,메모\n"김,가나","첫 줄\n둘째 ""줄"""\n\n'),
    ).toEqual([
      ["이름", "메모"],
      ["김,가나", '첫 줄\n둘째 "줄"'],
    ]);
  });
});

describe("계약 관계자·증권 칸", () => {
  it("증권번호·계약자·피보험자·수익자·납입을 읽고, 빈 칸으로 다시 가져와도 넣어 둔 값을 지우지 않는다", () => {
    const first = importSheet(
      emptyBook(),
      [
        HEADER,
        row({
          고객명: "김가나",
          보험사: "가상손해보험",
          상품명: "건강보험",
          증권번호: "L123",
          계약자: "김부모",
          피보험자: "김가나",
          수익자: "법정상속인",
          납입기간: "20년납",
          납입주기: "월납",
        }),
      ],
      NOW,
      ids(),
    ).book;
    const contract = Object.values(first.contracts)[0]!;
    expect(contract).toMatchObject({
      policyNumber: "L123",
      holderName: "김부모",
      insuredName: "김가나",
      beneficiaryName: "법정상속인",
      payPeriod: "20년납",
      payCycle: "월납",
    });
    const again = importSheet(
      first,
      [
        HEADER,
        row({ 고객명: "김가나", 보험사: "가상손해보험", 상품명: "건강보험" }),
      ],
      NOW,
      ids(),
    ).book;
    expect(Object.values(again.contracts)[0]).toMatchObject({
      policyNumber: "L123",
      beneficiaryName: "법정상속인",
    });
  });
});
