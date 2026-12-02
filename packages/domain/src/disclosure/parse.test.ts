import { normalizeKcd, parseDate, parseHiraRecords } from "./index";

const codes = (input: Parameters<typeof parseHiraRecords>[0]) =>
  parseHiraRecords(input).warnings.map((w) => w.code);

describe("A) 파서 — CSV · BOM · 따옴표 · TSV · 헤더 별칭", () => {
  const csv = [
    "﻿진료개시일,병의원명,진료형태,상병코드,상병명,일수,비고,환자명,주민등록번호",
    '2026-11-10,테스트병원,외래,J20.9,"급성기관지염, 상세불명",,"""재검사"" 권유\n다음 줄",고객A,******-*******',
    "2026-02-10,테스트병원,입원,J18.9,폐렴,9,,고객A,******-*******",
  ].join("\r\n");

  it('BOM·따옴표(쉼표·줄바꿈·"")가 든 CSV 를 읽는다', () => {
    const { records, meta } = parseHiraRecords(csv);
    expect(meta.format).toBe("csv");
    expect(meta.delimiter).toBe(",");
    expect(records).toHaveLength(2);
    expect(records[0]).toMatchObject({
      row: 1,
      date: "2026-11-10",
      institution: "테스트병원",
      visitType: "외래",
      kcd: ["J20.9"],
      diseases: ["급성기관지염", "상세불명"],
      days: null,
      memo: '"재검사" 권유\n다음 줄',
      category: "medical",
    });
    expect(records[1]).toMatchObject({ visitType: "입원", days: 9 });
  });

  it("개인식별 열은 값을 읽지 않고 열 이름만 남긴다", () => {
    const parsed = parseHiraRecords(csv);
    expect(parsed.meta.droppedColumns).toEqual(["환자명", "주민등록번호"]);
    expect(parsed.warnings.map((w) => w.code)).toContain("PII_COLUMNS_DROPPED");
    const dump = JSON.stringify(parsed);
    expect(dump).not.toContain("고객A");
    expect(dump).not.toContain("******");
  });

  it.each([
    ["생년월일"],
    ["연락처"],
    ["주소"],
    ["이메일"],
    ["수진자명"],
    ["카드번호"],
    ["계좌번호"],
  ])("개인식별 열 %s 도 버린다", (header) => {
    const parsed = parseHiraRecords(
      `진료일,병원명,${header}\n2026-11-10,테스트병원,가짜값-0000`,
    );
    expect(parsed.meta.droppedColumns).toEqual([header]);
    expect(JSON.stringify(parsed)).not.toContain("가짜값");
  });

  it.each([
    ["\t", "tsv"],
    [";", "csv"],
    ["|", "csv"],
  ])("구분자 %j 를 알아본다", (d, format) => {
    const text = [
      ["진료일자", "요양기관명", "진료구분", "주상병코드"].join(d),
      ["2026-11-10", "테스트병원", "외래", "J20.9"].join(d),
    ].join("\n");
    const { records, meta } = parseHiraRecords(text);
    expect(meta.delimiter).toBe(d);
    expect(meta.format).toBe(format);
    expect(records[0]).toMatchObject({
      date: "2026-11-10",
      institution: "테스트병원",
      kcd: ["J20.9"],
    });
  });

  it("delimiter 옵션으로 강제 지정한다", () => {
    const { records } = parseHiraRecords(
      "진료일;병원명\n2026-11-10;테스트병원, 본원",
      {
        delimiter: ";",
      },
    );
    expect(records[0]?.institution).toBe("테스트병원, 본원");
  });

  it("앞쪽 제목 줄은 건너뛴다", () => {
    const text =
      "내 진료정보 열람\n조회기간: 2021-12-01 ~ 2026-12-01\n진료개시일\t병의원명\t상병코드\n2026-11-10\t테스트병원\tJ20.9\n2026-11-11\t테스트병원\tJ20.9";
    const parsed = parseHiraRecords(text);
    expect(parsed.meta.titleRowsSkipped).toBe(2);
    expect(parsed.warnings.map((w) => w.code)).toContain("TITLE_ROWS_SKIPPED");
    expect(parsed.records).toHaveLength(2);
  });

  it("구분자가 없으면 공백 2칸 이상으로 나눈다", () => {
    const parsed = parseHiraRecords(
      "진료일  병원명  진료형태  상병코드\n2026-11-10  테스트병원  외래  J20.9",
    );
    expect(parsed.meta.format).toBe("text");
    expect(parsed.warnings.map((w) => w.code)).toContain("WHITESPACE_GUESS");
    expect(parsed.records[0]).toMatchObject({
      date: "2026-11-10",
      institution: "테스트병원",
      visitType: "외래",
      kcd: ["J20.9"],
    });
  });

  it("머리글이 없으면 값의 모양으로 열을 추정하고 알린다", () => {
    const parsed = parseHiraRecords(
      "2026-11-10,테스트병원,외래,J20.9,3\n2026-02-10,테스트병원,입원,J18.9,9",
    );
    expect(parsed.warnings.map((w) => w.code)).toContain("MISSING_HEADER");
    expect(parsed.meta.adapter).toBe("headerless");
    expect(parsed.records[1]).toMatchObject({
      date: "2026-02-10",
      institution: "테스트병원",
      visitType: "입원",
      kcd: ["J18.9"],
      days: 9,
    });
  });

  it("머리글 없는 표의 이름·주민번호 모양 열은 추정하지 않는다", () => {
    const parsed = parseHiraRecords(
      "2026-11-10,고객A,******-*******,테스트병원,J20.9\n2026-11-12,고객A,******-*******,테스트병원,J20.9",
    );
    expect(parsed.records).toHaveLength(2);
    expect(JSON.stringify(parsed)).not.toContain("고객A");
    expect(JSON.stringify(parsed)).not.toContain("******");
  });

  it("헤더 별칭 — 조제일자·약국명·투약일수·약품명·성분명", () => {
    const { records } = parseHiraRecords(
      "조제일자,약국명,약품명,성분명,투약일수\n2026-11-10,테스트약국,테스트정,테스트성분,30일",
    );
    expect(records[0]).toMatchObject({
      date: "2026-11-10",
      institution: "테스트약국",
      pharmacy: true,
      category: "medication",
      drugs: ["테스트정"],
      ingredients: ["테스트성분"],
      medicationDays: 30,
      days: 30,
    });
  });

  it("한 칸의 여러 상병과 주·부상병코드 열을 합친다", () => {
    const { records } = parseHiraRecords(
      '진료일,병원명,주상병코드,부상병코드,상병명\n2026-11-10,테스트병원,J209,J30.0,\n2026-11-11,테스트병원,,,"급성기관지염(J20.9), 비염(J30.0)"',
    );
    expect(records[0]?.kcd).toEqual(["J20.9", "J30.0"]);
    expect(records[1]?.kcd).toEqual(["J20.9", "J30.0"]);
    expect(records[1]?.diseases).toEqual(["급성기관지염", "비염"]);
  });

  it("심평원 기본진료 머리글 — 진단과는 병명이 아니고, A/B 접두 코드와 $ 를 읽는다", () => {
    const parsed = parseHiraRecords(
      [
        "순번,진료시작일,병·의원(약국),진단과,입원/외래,주상병코드,주상병명,내원일수",
        "1,2026-11-10,테스트병원,내과,외래,AI109,본태성 고혈압,1",
        "2,2026-11-10,테스트약국,,외래,$,해당없음,1",
        "3,2026-02-10,테스트병원,외과,입원,AJ189,폐렴,9",
      ].join("\n"),
    );
    const [visit, pharmacy, stay] = parsed.records;
    expect(parsed.meta.unmappedHeaders).toEqual(["순번", "진단과"]);
    expect(visit).toMatchObject({
      institution: "테스트병원",
      visitType: "외래",
      kcd: ["I10.9"],
      diseases: ["본태성 고혈압"],
      visitDays: 1,
      days: null,
      medicationDays: null,
    });
    expect(JSON.stringify(parsed.records)).not.toContain("내과");
    expect(pharmacy).toMatchObject({
      pharmacy: true,
      category: "medication",
      kcd: [],
      diseases: [],
      medicationDays: null,
    });
    expect(stay).toMatchObject({ visitType: "입원", kcd: ["J18.9"], days: 9 });
  });

  it("심평원 처방조제 머리글 — 총 투약일수가 투약일수다", () => {
    const { records, meta } = parseHiraRecords(
      "순번,진료시작일,병·의원&약국,처방/조제,약품명,성분명,1회 투약량,1일 투여횟수,총 투약일수\n1,2026-06-22,테스트약국,조제,테스트정,테스트성분,1,2,90",
    );
    expect(meta.mappedHeaders["총 투약일수"]).toBe("medicationDays");
    expect(records[0]).toMatchObject({
      date: "2026-06-22",
      institution: "테스트약국",
      drugs: ["테스트정"],
      ingredients: ["테스트성분"],
      medicationDays: 90,
      category: "medication",
    });
  });

  it("객체 배열 — kcd 문자열을 배열로, 날짜 모양을 통일하고 개인식별 키는 버린다", () => {
    const parsed = parseHiraRecords([
      {
        date: "2026.11.10",
        institution: "테스트병원",
        visitType: "외래",
        kcd: "j209",
        disease: "급성기관지염",
        환자명: "고객A",
      },
      { date: "20260210", institution: "테스트병원", kcd: ["J18.9", "J20.9"] },
    ]);
    expect(parsed.meta.format).toBe("objects");
    expect(parsed.records[0]).toMatchObject({
      date: "2026-11-10",
      kcd: ["J20.9"],
      diseases: ["급성기관지염"],
    });
    expect(parsed.records[1]?.kcd).toEqual(["J18.9", "J20.9"]);
    expect(parsed.meta.droppedColumns).toEqual(["환자명"]);
    expect(JSON.stringify(parsed)).not.toContain("고객A");
  });

  it("{ headers, rows } 와 JSON 글자도 받는다", () => {
    const table = {
      headers: ["진료일", "병원명", "상병코드"],
      rows: [["2026-11-10", "테스트병원", "J20.9"]],
    };
    expect(parseHiraRecords(table).records[0]?.kcd).toEqual(["J20.9"]);
    expect(parseHiraRecords(table).meta.format).toBe("table");
    const json = JSON.stringify({
      rows: [{ date: "2026-11-10", institution: "테스트병원" }],
    });
    expect(parseHiraRecords(json).records[0]?.institution).toBe("테스트병원");
  });

  it("못 읽는 날짜는 레코드를 남기고 BAD_DATE 로 알린다", () => {
    const parsed = parseHiraRecords(
      "진료일,병원명\n날짜아님,테스트병원\n2026-02-30,테스트병원 분원\n2026-11-10,테스트병원",
    );
    expect(parsed.records.map((r) => r.date)).toEqual([
      null,
      null,
      "2026-11-10",
    ]);
    expect(
      parsed.warnings.filter((w) => w.code === "BAD_DATE").map((w) => w.row),
    ).toEqual([1, 2]);
  });

  it("빈 입력·지원하지 않는 입력·읽을 줄 없음", () => {
    expect(codes("")).toEqual(["EMPTY_INPUT"]);
    expect(codes("  \n ")).toEqual(["EMPTY_INPUT"]);
    expect(codes(null)).toEqual(["EMPTY_INPUT"]);
    expect(codes([])).toEqual(["EMPTY_INPUT"]);
    expect(codes(123 as never)).toEqual(["UNSUPPORTED_INPUT"]);
    expect(codes("아무 글자나 적은 메모")).toEqual([
      "UNKNOWN_FORMAT",
      "NO_VALID_ROWS",
    ]);
    expect(codes("진료일,병원명\n날짜아님,테스트병원")).toContain(
      "NO_VALID_ROWS",
    );
    expect(codes("병원명,상병코드\n테스트병원,J20.9")).toContain(
      "ADAPTER_MISSING_FIELD",
    );
  });

  it("완전히 같은 줄은 한 번만 — dedupe:false 면 그대로", () => {
    const text =
      "진료일,병원명,상병코드\n2026-11-10,테스트병원,J20.9\n2026-11-10,테스트병원,J20.9";
    const parsed = parseHiraRecords(text);
    expect(parsed.records).toHaveLength(1);
    expect(parsed.meta.duplicateRows).toBe(1);
    expect(parsed.warnings.map((w) => w.code)).toContain("DUPLICATE_ROWS");
    expect(parseHiraRecords(text, { dedupe: false }).records).toHaveLength(2);
  });

  it("제왕절개·수술명·일수 칸", () => {
    const { records } = parseHiraRecords(
      "진료일,퇴원일,병원명,진료형태,수술명,재원일수\n2026-05-01,2026-05-05,테스트병원,입원,제왕절개,5",
    );
    expect(records[0]).toMatchObject({
      endDate: "2026-05-05",
      surgeryName: "제왕절개",
      days: 5,
      medicationDays: null,
    });
  });
});

describe("날짜·상병코드 읽기", () => {
  it.each([
    ["2024-02-29", "2024-02-29"],
    ["2024.02.29", "2024-02-29"],
    ["2024/2/9", "2024-02-09"],
    ["20240229", "2024-02-29"],
    ["2024년 2월 9일", "2024-02-09"],
    ["2026-11-20 5:21 PM", "2026-11-20"],
    ["2023-02-29", null],
    ["2026-13-01", null],
    ["병원", null],
  ])("parseDate(%s) → %s", (input, expected) => {
    expect(parseDate(input)).toBe(expected);
  });

  it("normalizeKcd", () => {
    expect(normalizeKcd("c189")).toMatchObject({
      full: "C18.9",
      base: "C18",
      key: "C18.90",
    });
    expect(normalizeKcd("I10")?.full).toBe("I10");
    expect(normalizeKcd("AI109")?.full).toBe("I10.9");
    expect(normalizeKcd("BM5456")?.full).toBe("M54.56");
    expect(normalizeKcd("AM6587")?.full).toBe("M65.87");
    expect(normalizeKcd("A09")?.full).toBe("A09");
    expect(normalizeKcd("B181")?.full).toBe("B18.1");
    expect(normalizeKcd("$")).toBeNull();
    expect(normalizeKcd("내과")).toBeNull();
    expect(normalizeKcd("")).toBeNull();
  });
});
