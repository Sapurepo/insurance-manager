import { addDays } from "../dates";
import { engine, matchCriticalDiseases, parseHiraRecords } from "./index";

const parse = (rows: Record<string, unknown>[]) =>
  parseHiraRecords(rows).records;
const AS_OF = "2026-12-01";

describe("B) 기준일 역산 — 달력 개월·윤년·경계일", () => {
  it("달력 개월로 거슬러 가고, 없는 날은 그 달 말일로", () => {
    expect(engine.windowStart("2026-03-31", 3)).toBe("2025-12-31");
    expect(engine.windowStart("2024-05-31", 3)).toBe("2024-02-29");
    expect(engine.windowStart("2025-03-31", 1)).toBe("2025-02-28");
    expect(engine.windowStart("2024-02-29", 12)).toBe("2023-02-28");
    expect(engine.windowStart("2026-12-01", 120)).toBe("2016-12-01");
  });

  it("exclusive 는 시작일 당일을 뺀다", () => {
    expect(engine.windowStart("2026-03-31", 3, "exclusive")).toBe("2026-01-01");
  });

  it.each([
    ["3개월", 3, "2026-09-01"],
    ["1년", 12, "2025-12-01"],
    ["2년", 24, "2024-12-01"],
    ["3년", 36, "2023-12-01"],
    ["5년", 60, "2021-12-01"],
    ["10년", 120, "2016-12-01"],
  ])("%s — 당일 포함, 하루 전 제외", (_label, months, start) => {
    const [onStart, dayBefore, today] = parse([
      { date: start, institution: "테스트병원" },
      { date: addDays(start, -1), institution: "테스트병원" },
      { date: AS_OF, institution: "테스트병원" },
    ]);
    expect(engine.windowStart(AS_OF, months)).toBe(start);
    expect(engine.isInWindow(onStart!, AS_OF, months)).toBe(true);
    expect(engine.isInWindow(dayBefore!, AS_OF, months)).toBe(false);
    expect(engine.isInWindow(today!, AS_OF, months)).toBe(true);
    expect(engine.isInWindow(onStart!, AS_OF, months, "exclusive")).toBe(false);
  });

  it("윤년 — 2024-02-29 의 1년 전은 2023-02-28 이고 그날은 포함", () => {
    const [r, before] = parse([
      { date: "2023-02-28", institution: "테스트병원" },
      { date: "2023-02-27", institution: "테스트병원" },
    ]);
    expect(engine.isInWindow(r!, "2024-02-29", 12)).toBe(true);
    expect(engine.isInWindow(before!, "2024-02-29", 12)).toBe(false);
  });

  it("미래 날짜와 날짜 없는 줄은 어느 창에도 들지 않는다", () => {
    const [future, bad] = parse([
      { date: "2026-12-02", institution: "테스트병원" },
      { date: "모름", institution: "테스트병원" },
    ]);
    expect(engine.isInWindow(future!, AS_OF, 3)).toBe(false);
    expect(engine.isInWindow(bad!, AS_OF, 120)).toBe(false);
    expect(engine.recordsInWindow([future!, bad!], AS_OF, 120)).toEqual([]);
  });

  it("창 시작일을 걸친 입원은 창 밖이지만 따로 찾을 수 있다", () => {
    const [stay] = parse([
      {
        date: "2025-12-25",
        institution: "테스트병원",
        visitType: "입원",
        days: 12,
      },
    ]);
    expect(engine.recordEndDate(stay!)).toBe("2026-01-05");
    expect(engine.isInWindow(stay!, "2026-03-31", 3)).toBe(false);
    expect(engine.spansWindowStart(stay!, "2026-03-31", 3)).toBe(true);
    expect(engine.spansWindowStart(stay!, "2026-03-31", 12)).toBe(false);
  });
});

describe("레코드 분류", () => {
  it("입원 — 진료형태 또는 퇴원일로 추정", () => {
    const [typed, inferred, outpatient] = parse([
      { date: "2026-01-01", institution: "테스트병원", visitType: "입원" },
      { date: "2026-01-01", endDate: "2026-01-04", institution: "테스트병원" },
      { date: "2026-01-02", institution: "테스트병원", visitType: "외래" },
    ]);
    expect(engine.isInpatient(typed!)).toBe(true);
    expect(engine.isInpatient(inferred!)).toBe(true);
    expect(engine.isInferredInpatient(inferred!)).toBe(true);
    expect(engine.isInpatient(outpatient!)).toBe(false);
  });

  it("수술·제왕절개·재검사·투약", () => {
    const [surgery, cesarean, byCode, recheck, med, plain] = parse([
      {
        date: "2026-01-01",
        institution: "테스트병원",
        surgeryName: "충수절제술",
      },
      {
        date: "2026-01-02",
        institution: "테스트병원",
        disease: "제왕절개 분만",
      },
      { date: "2026-01-03", institution: "테스트병원", kcd: "O82.0" },
      { date: "2026-01-04", institution: "테스트병원", memo: "추가검사 필요" },
      {
        date: "2026-01-05",
        institution: "테스트약국",
        drug: "테스트정",
        days: 3,
      },
      { date: "2026-01-06", institution: "테스트병원", disease: "감기" },
    ]);
    expect(engine.isSurgery(surgery!)).toBe(true);
    expect(engine.isCesarean(surgery!)).toBe(false);
    expect(engine.isCesarean(cesarean!)).toBe(true);
    expect(engine.isSurgery(cesarean!)).toBe(true);
    expect(engine.isCesarean(byCode!)).toBe(true);
    expect(engine.isRecheck(recheck!)).toBe(true);
    expect(engine.isMedication(med!)).toBe(true);
    expect(med!.medicationDays).toBe(3);
    for (const check of [
      engine.isSurgery,
      engine.isCesarean,
      engine.isRecheck,
      engine.isMedication,
      engine.isInpatient,
    ])
      expect(check(plain!)).toBe(false);
  });

  it.each([
    "재검사",
    "재검",
    "추가검사",
    "정밀검사",
    "추적검사",
    "추적관찰",
    "재촬영",
    "조직검사",
  ])("재검사 글자 %s", (word) => {
    const [r] = parse([
      {
        date: "2026-01-01",
        institution: "테스트병원",
        disease: `${word} 소견`,
      },
    ]);
    expect(engine.isRecheck(r!)).toBe(true);
  });

  it("중대질병 — 레코드 단위", () => {
    const [r] = parse([
      { date: "2026-01-01", institution: "테스트병원", kcd: "AI109" },
    ]);
    expect(engine.criticalMatches(r!)).toEqual([]);
    expect(
      engine.criticalMatches(r!, { includeOptionalDiseases: true })[0]?.disease,
    ).toBe("고혈압");
  });
});

describe("E) 10대 중대질병 KCD 매핑", () => {
  const names = (codes: string[], optional = false) =>
    matchCriticalDiseases(codes, [], { includeOptionalDiseases: optional }).map(
      (m) => m.disease,
    );

  it.each([
    ["C18.9", ["암"]],
    ["C00", ["암"]],
    ["C97", ["암"]],
    ["C91.0", ["암", "백혈병"]],
    ["D05.1", ["암"]],
    ["I63.9", ["뇌졸중·뇌출혈·뇌경색"]],
    ["I60", ["뇌졸중·뇌출혈·뇌경색"]],
    ["I69.4", ["뇌졸중·뇌출혈·뇌경색"]],
    ["I21.0", ["급성심근경색"]],
    ["I22.9", ["급성심근경색"]],
    ["I20.0", ["협심증"]],
    ["I05.0", ["심장판막증"]],
    ["I35.0", ["심장판막증"]],
    ["K70.3", ["간경화증"]],
    ["K74.3", ["간경화증"]],
    ["K74.6", ["간경화증"]],
    ["K74.60", ["간경화증"]],
  ])("%s → %j", (code, expected) => {
    expect(names([code])).toEqual(expected);
  });

  it.each([
    "D10",
    "D12.6",
    "D36.9",
    "K74.0",
    "K74.1",
    "K70.0",
    "K70.4",
    "I25.1",
    "I23",
    "I33",
    "I38",
    "I70",
    "J20.9",
    "C98",
  ])("제외 범위 %s 는 해당 없음", (code) => {
    expect(names([code], true)).toEqual([]);
  });

  it("고혈압·당뇨병·에이즈는 선택 항목일 때만", () => {
    for (const code of ["I10", "I15.0", "E11.9", "E14", "B20", "B24", "Z21"])
      expect(names([code])).toEqual([]);
    expect(names(["I10"], true)).toEqual(["고혈압"]);
    expect(names(["E11.9"], true)).toEqual(["당뇨병"]);
    expect(names(["B20"], true)).toEqual(["에이즈(HIV)"]);
    expect(names(["Z21"], true)).toEqual(["에이즈(HIV)"]);
    expect(names(["E15", "I16", "B25"], true)).toEqual([]);
  });

  it("코드는 대소문자·점·A/B 접두와 상관없이 읽는다", () => {
    expect(names(["c189"])).toEqual(["암"]);
    expect(names(["AI639"])).toEqual(["뇌졸중·뇌출혈·뇌경색"]);
    expect(matchCriticalDiseases(["C18.9"])[0]).toMatchObject({
      via: "code",
      code: "C18.9",
      optional: false,
    });
  });

  it("세분류 없는 K74 는 확인 대상으로 올린다", () => {
    expect(names(["K74"])).toEqual(["간경화증"]);
  });

  it("코드가 없을 때만 상병명으로 본다", () => {
    expect(matchCriticalDiseases([], ["위암"])[0]).toMatchObject({
      disease: "암",
      via: "name",
      name: "위암",
    });
    expect(matchCriticalDiseases([], ["급성 심근경색증"])[0]?.disease).toBe(
      "급성심근경색",
    );
    expect(matchCriticalDiseases(["J20.9"], ["위암"])).toEqual([]);
    expect(matchCriticalDiseases(["$"], ["뇌경색"])[0]?.via).toBe("name");
    expect(matchCriticalDiseases([], ["고혈압"])).toEqual([]);
    expect(matchCriticalDiseases([], ["양성 종양", "감기"])).toEqual([]);
  });
});

describe("7일 이상 치료 묶음", () => {
  const visit = (date: string, extra: Record<string, unknown> = {}) => ({
    date,
    institution: "테스트병원",
    visitType: "외래",
    kcd: "M54.5",
    disease: "요통",
    ...extra,
  });
  const episodes = (rows: Record<string, unknown>[], gapDays?: number) =>
    engine.treatmentEpisodes(parse(rows), {
      asOfDate: AS_OF,
      months: 60,
      gapDays,
    });

  it("통원 6/1·6/8 = 8일(첫 방문~마지막 방문)", () => {
    const [e, ...rest] = episodes([visit("2026-06-01"), visit("2026-06-08")]);
    expect(rest).toEqual([]);
    expect(e).toMatchObject({
      institution: "테스트병원",
      diseaseKey: "M54",
      startDate: "2026-06-01",
      endDate: "2026-06-08",
      days: 8,
      spanDays: 8,
      sumDays: null,
      basis: "visit_span",
      visits: 2,
      rows: [1, 2],
    });
  });

  it("3일 입원 + 4일 입원 = 7일(일수 합계)", () => {
    const [e] = episodes([
      visit("2026-06-01", { visitType: "입원", days: 3 }),
      visit("2026-06-04", { visitType: "입원", days: 4 }),
    ]);
    expect(e).toMatchObject({
      days: 7,
      sumDays: 7,
      basis: "prescription_days_sum",
    });
  });

  it("9일 입원 한 건도 묶음이다", () => {
    expect(
      episodes([visit("2026-06-01", { visitType: "입원", days: 9 })])[0]?.days,
    ).toBe(9);
  });

  it("간격이 8일이면 잇지 않고, 간격 옵션을 늘리면 잇는다", () => {
    const rows = [visit("2026-06-01"), visit("2026-06-09")];
    expect(episodes(rows)).toEqual([]);
    expect(episodes(rows, 8)[0]?.days).toBe(9);
  });

  it("기관이나 상병이 다르면 잇지 않는다", () => {
    expect(
      episodes([
        visit("2026-06-01"),
        visit("2026-06-08", { institution: "테스트의원" }),
      ]),
    ).toEqual([]);
    expect(
      episodes([
        visit("2026-06-01"),
        visit("2026-06-08", { kcd: "J20.9", disease: "기관지염" }),
      ]),
    ).toEqual([]);
  });

  it("코드가 없으면 상병명으로 묶는다", () => {
    const rows = [
      { date: "2026-06-01", institution: "테스트병원", disease: "요통" },
      { date: "2026-06-07", institution: "테스트병원", disease: "요통" },
    ];
    expect(episodes(rows)[0]).toMatchObject({ diseaseKey: "요통", days: 7 });
  });

  it("창 개월 수는 부르는 쪽이 정한다", () => {
    const records = parse([visit("2024-06-01"), visit("2024-06-08")]);
    const run = (months: number) =>
      engine.treatmentEpisodes(records, { asOfDate: AS_OF, months });
    expect(run(24)).toEqual([]);
    expect(run(36)).toHaveLength(1);
  });
});

describe("F) 30일 이상 투약 — 단일 / 같은 약 연속 / 같은 상병 누적", () => {
  const rx = (
    date: string,
    days: number | null,
    extra: Record<string, unknown> = {},
  ) => ({
    date,
    institution: "테스트약국",
    drug: "테스트정",
    ...(days === null ? {} : { medicationDays: days }),
    ...extra,
  });
  const find = (
    rows: Record<string, unknown>[],
    months = 60,
    gapDays?: number,
  ) =>
    engine.medication30dFindings(parse(rows), {
      asOfDate: AS_OF,
      months,
      gapDays,
    });

  it("한 번에 30일 이상은 single 에만", () => {
    const f = find([rx("2026-08-01", 30, { kcd: "I10" })]);
    expect(f.single).toHaveLength(1);
    expect(f.single[0]).toMatchObject({
      kind: "single",
      basis: "single_prescription_days",
      totalDays: 30,
      count: 1,
      startDate: "2026-08-01",
      endDate: "2026-08-30",
    });
    expect(f.accumulated).toEqual([]);
    expect(f.sameDisease).toEqual([]);
    expect(find([rx("2026-08-01", 29, { kcd: "I10" })]).single).toEqual([]);
  });

  it("같은 약 15일 + 15일 연속은 accumulated", () => {
    const f = find([
      rx("2026-08-01", 15, { kcd: "I10" }),
      rx("2026-08-16", 15, { kcd: "E11" }),
    ]);
    expect(f.single).toEqual([]);
    expect(f.accumulated).toHaveLength(1);
    expect(f.accumulated[0]).toMatchObject({
      basis: "prescription_days_chain",
      label: "테스트정",
      totalDays: 30,
      count: 2,
      rows: [1, 2],
    });
    expect(f.sameDisease).toEqual([]);
  });

  it("같은 약이라도 간격이 30일을 넘으면 잇지 않는다(간격 옵션으로 조정)", () => {
    const rows = [
      rx("2026-01-01", 15, { kcd: "I10" }),
      rx("2026-03-01", 15, { kcd: "E11" }),
    ];
    expect(find(rows).accumulated).toEqual([]);
    expect(find(rows, 60, 45).accumulated).toHaveLength(1);
  });

  it("성분이 같으면 약 이름이 달라도 같은 약으로 본다", () => {
    const f = find([
      rx("2026-08-01", 15, { ingredient: "테스트성분", kcd: "I10" }),
      rx("2026-08-16", 15, {
        drug: "테스트캡슐",
        ingredient: "테스트성분",
        kcd: "E11",
      }),
    ]);
    expect(f.accumulated).toHaveLength(1);
  });

  it("약이 달라도 같은 상병으로 누적 30일 이상이면 sameDisease", () => {
    const f = find([
      rx("2026-02-01", 20, {
        drug: "테스트정A",
        kcd: "I10.9",
        disease: "고혈압",
      }),
      rx("2026-08-01", 15, {
        drug: "테스트정B",
        kcd: "I10.0",
        disease: "고혈압",
      }),
    ]);
    expect(f.single).toEqual([]);
    expect(f.accumulated).toEqual([]);
    expect(f.sameDisease).toHaveLength(1);
    expect(f.sameDisease[0]).toMatchObject({
      basis: "same_disease_days_sum",
      key: "I10",
      totalDays: 35,
      count: 2,
    });
  });

  it("처방조제 줄에 병명이 없으면 같은 날 진료의 상병을 빌린다", () => {
    const visit = (date: string) => ({
      date,
      institution: "테스트병원",
      visitType: "외래",
      kcd: "AI109",
      disease: "고혈압",
    });
    const f = find([
      visit("2026-02-01"),
      rx("2026-02-01", 20, { drug: "테스트정A" }),
      visit("2026-08-01"),
      rx("2026-08-01", 15, { drug: "테스트정B" }),
    ]);
    expect(f.sameDisease.map((x) => x.key)).toEqual(["I10"]);
    expect(f.sameDisease[0]?.label).toBe("고혈압(I10)");
  });

  describe("약국 조제 3회 이상(투약일수 자료 없음)", () => {
    const day = (date: string) => [
      {
        date,
        institution: "테스트병원",
        visitType: "외래",
        kcd: "AI109",
        disease: "고혈압",
      },
      {
        date,
        institution: "테스트약국",
        visitType: "외래",
        kcd: "$",
        disease: "해당없음",
      },
    ];

    it("같은 병으로 3회면 확인 대상으로 올린다", () => {
      const f = find([
        ...day("2026-03-01"),
        ...day("2026-05-01"),
        ...day("2026-07-01"),
      ]);
      expect(f.pharmacyVisits).toHaveLength(1);
      expect(f.pharmacyVisits[0]).toMatchObject({
        kind: "pharmacyVisits",
        basis: "pharmacy_visit_count",
        key: "I10",
        totalDays: null,
        count: 3,
        startDate: "2026-03-01",
        endDate: "2026-07-01",
      });
      expect(f.single.concat(f.accumulated, f.sameDisease)).toEqual([]);
    });

    it("2회면 올리지 않는다", () => {
      expect(
        find([...day("2026-03-01"), ...day("2026-05-01")]).pharmacyVisits,
      ).toEqual([]);
    });

    it("병이 다르면 따로 센다", () => {
      const other = day("2026-07-01").map((r) =>
        r.institution === "테스트병원"
          ? { ...r, kcd: "J20.9", disease: "기관지염" }
          : r,
      );
      expect(
        find([...day("2026-03-01"), ...day("2026-05-01"), ...other])
          .pharmacyVisits,
      ).toEqual([]);
    });

    it("같은 날 진료가 없으면 '상병 미상'으로 묶어 올린다", () => {
      const f = find(
        ["2026-03-01", "2026-05-01", "2026-07-01"].map((date) => ({
          date,
          institution: "테스트약국",
        })),
      );
      expect(f.pharmacyVisits[0]).toMatchObject({ key: "상병 미상", count: 3 });
    });

    it("처방조제 자료(투약일수)가 있으면 횟수가 아니라 일수로 계산한다", () => {
      const withDays = (date: string) => [
        ...day(date),
        rx(date, 7, { drug: "테스트정" }),
      ];
      const f = find([
        ...withDays("2026-03-01"),
        ...withDays("2026-05-01"),
        ...withDays("2026-07-01"),
      ]);
      expect(f.pharmacyVisits).toEqual([]);
      expect(f.sameDisease).toEqual([]);
      expect(f.accumulated).toEqual([]);
    });
  });

  describe("복용 기간", () => {
    it("6/22 에 90일분이면 9/19 까지 복용 — 3개월 창(9/1~)과 겹친다", () => {
      const [long, short] = parse([
        rx("2026-06-22", 90),
        rx("2026-06-22", 30, { drug: "테스트정B" }),
      ]);
      expect(engine.medicationPeriod(long!)).toEqual({
        start: "2026-06-22",
        end: "2026-09-19",
      });
      expect(engine.isInWindow(long!, AS_OF, 3)).toBe(true);
      expect(engine.isInWindow(short!, AS_OF, 3)).toBe(false);
      expect(engine.spansWindowStart(long!, AS_OF, 3)).toBe(false);
    });

    it("복용이 창 시작 전날 끝나면 겹치지 않는다", () => {
      const [r] = parse([rx("2026-06-04", 89)]);
      expect(engine.medicationPeriod(r!)?.end).toBe("2026-08-31");
      expect(engine.isInWindow(r!, AS_OF, 3)).toBe(false);
      const [edge] = parse([rx("2026-06-04", 90)]);
      expect(engine.isInWindow(edge!, AS_OF, 3)).toBe(true);
    });

    it("내원일수는 투약일수가 아니다", () => {
      const [r] = parse([
        {
          진료시작일: "2026-06-22",
          "병·의원(약국)": "테스트약국",
          내원일수: 90,
        },
      ]);
      expect(r!.medicationDays).toBeNull();
      expect(engine.medicationPeriod(r!)).toBeNull();
      expect(engine.isInWindow(r!, AS_OF, 3)).toBe(false);
    });
  });

  it("창 개월 수는 부르는 쪽이 정한다", () => {
    const rows = [rx("2024-06-01", 30)];
    expect(find(rows, 24).single).toEqual([]);
    expect(find(rows, 36).single).toHaveLength(1);
  });
});
