import {
  analyze,
  evaluateDisclosure,
  HIRA_DATA_LIMITS,
  parseHiraRecords,
  SIMPLIFIED_PRODUCTS,
  STANDARD_DISCLAIMER,
  type DisclosureResult,
  type Judgement,
} from "./index";

declare global {
  interface ImportMeta {
    glob(
      pattern: string,
      options: { query: "?raw"; import: "default"; eager: true },
    ): Record<string, string>;
  }
}

const AS_OF = "2026-12-01";
type Row = Record<string, unknown>;
const run = (rows: Row[], options: Parameters<typeof analyze>[1] = {}) =>
  analyze(rows, { asOfDate: AS_OF, ...options }).result;
const visit = (date: string, extra: Row = {}): Row => ({
  date,
  institution: "테스트병원",
  visitType: "외래",
  kcd: "J20.9",
  disease: "급성기관지염",
  ...extra,
});
const stay = (date: string, days: number, extra: Row = {}): Row =>
  visit(date, {
    visitType: "입원",
    kcd: "J18.9",
    disease: "폐렴",
    days,
    ...extra,
  });
const warningCodes = (r: DisclosureResult) => r.warnings.map((w) => w.code);

describe("C) 일반고지 — 3개월 · 1년 · 5년", () => {
  it("3개월 이내 외래 한 건이면 3개월 해당", () => {
    const r = run([visit("2026-11-10")]);
    expect(r.general.m3).toMatchObject({
      months: 3,
      windowStart: "2026-09-01",
      windowEnd: AS_OF,
      hit: true,
      count: 1,
      status: "HIT",
      badgeText: "해당",
      needsManualCheck: false,
      categories: { "진찰·검사": 1, 입원: 0, 수술: 0, 투약: 0 },
    });
    expect(r.general.m3.items[0]).toMatchObject({
      row: 1,
      date: "2026-11-10",
      institution: "테스트병원",
      kcd: ["J20.9"],
      text: "2026-11-10 · 테스트병원 · 외래 · 급성기관지염",
    });
    expect(r.general.y1.hit).toBe(false);
    expect(r.general.y5.hit).toBe(false);
    expect(r.flags.consult3m.hit).toBe(true);
    expect(r.summary.headline).toBe(
      "일반고지 3개월 해당 / 간편고지 조회자료 없음 · 확인 필요",
    );
  });

  it("3개월 경계 — 당일(9/1) 포함, 하루 전 제외, exclusive 면 당일 제외", () => {
    expect(run([visit("2026-09-01")]).general.m3.hit).toBe(true);
    expect(run([visit("2026-08-31")]).general.m3.hit).toBe(false);
    expect(
      run([visit("2026-09-01")], { boundary: "exclusive" }).general.m3.hit,
    ).toBe(false);
    expect(
      run([visit("2026-09-02")], { boundary: "exclusive" }).general.m3.hit,
    ).toBe(true);
  });

  it("3개월 투약은 따로 센다", () => {
    const r = run([
      visit("2026-11-10"),
      {
        date: "2026-11-10",
        institution: "테스트약국",
        drug: "테스트정",
        medicationDays: 3,
      },
      stay("2026-10-01", 2),
      visit("2026-10-20", { surgeryName: "용종절제술" }),
    ]);
    expect(r.general.m3.count).toBe(4);
    expect(r.general.m3.categories).toEqual({
      "진찰·검사": 1,
      입원: 1,
      수술: 1,
      투약: 1,
    });
    expect(r.general.m3.medication).toMatchObject({ hit: true, count: 1 });
    expect(r.flags.medication3m.hit).toBe(true);
    expect(r.general.m3.medication.items[0]?.text).toBe(
      "2026-11-10 · 테스트약국 · 투약 · 테스트정 · 3일 · 복용 ~2026-11-12",
    );
  });

  it("복용 기간이 3개월 창과 겹치면 3개월 이내 투약", () => {
    const rx = (days: number): Row => ({
      date: "2026-06-22",
      institution: "테스트약국",
      drug: "테스트정",
      medicationDays: days,
    });
    const long = run([rx(90)]);
    expect(long.general.m3.medication.hit).toBe(true);
    expect(long.general.m3.hit).toBe(true);
    expect(long.flags.medication3m.status).toBe("HIT");
    expect(long.boundaryOverlaps).toEqual([]);
    const short = run([rx(30)]);
    expect(short.general.m3.medication.hit).toBe(false);
    expect(short.general.m3.status).toBe("NONE_IN_COVERAGE");
  });

  it("1년 이내 재검사 소견 — 글자가 있는 기록만", () => {
    const r = run([
      visit("2026-03-01", { memo: "재검사 권유" }),
      visit("2026-04-01"),
      visit("2025-11-30", { memo: "추가검사 필요" }),
    ]);
    expect(r.general.y1).toMatchObject({
      months: 12,
      windowStart: "2025-12-01",
      hit: true,
      count: 1,
      status: "HIT",
    });
    expect(r.general.y1.note).toContain("본인에게 확인");
    expect(r.general.m3.hit).toBe(false);
    expect(r.flags.recheck1y.hit).toBe(true);
    expect(
      run([visit("2025-12-01", { memo: "정밀검사" })]).general.y1.hit,
    ).toBe(true);
  });

  it("5년 이내 입원 — 경계일 포함, 하루 전 제외", () => {
    const r = run([stay("2021-12-01", 9)]);
    expect(r.general.y5).toMatchObject({
      months: 60,
      windowStart: "2021-12-01",
      hit: true,
      status: "HIT",
    });
    expect(r.general.y5.categories.inpatient).toMatchObject({
      hit: true,
      count: 1,
      status: "HIT",
      badgeText: "해당",
    });
    expect(r.general.y5.categories.inpatient.items[0]?.text).toBe(
      "2021-12-01 · 테스트병원 · 입원 · 폐렴 · 9일",
    );
    expect(r.flags.hospitalization5y.hit).toBe(true);
    expect(r.flags.surgery5y.hit).toBe(false);
    const before = run([stay("2021-11-30", 1)]);
    expect(before.general.y5.categories.inpatient.hit).toBe(false);
    expect(before.general.y5.categories.inpatient.status).toBe(
      "NONE_IN_COVERAGE",
    );
  });

  it("퇴원일만 있어도 입원으로 추정한다", () => {
    const r = run([
      { date: "2025-03-01", endDate: "2025-03-04", institution: "테스트병원" },
    ]);
    expect(r.general.y5.categories.inpatient.hit).toBe(true);
  });

  it("5년 이내 수술 — 제왕절개는 따로 표시", () => {
    const r = run([
      visit("2024-05-01", { surgeryName: "충수절제술" }),
      visit("2023-05-01", {
        visitType: "입원",
        surgeryName: "제왕절개",
        days: 5,
      }),
    ]);
    const { surgery } = r.general.y5.categories;
    expect(surgery).toMatchObject({ hit: true, count: 2 });
    expect(surgery.cesarean).toMatchObject({ hit: true, count: 1 });
    expect(surgery.cesarean.items[0]?.cesarean).toBe(true);
    expect(r.flags.surgery5y.hit).toBe(true);
    expect(r.flags.cesarean5y.hit).toBe(true);
    expect(run([visit("2024-05-01")]).flags.cesarean5y).toMatchObject({
      hit: false,
      status: "NONE_IN_COVERAGE",
    });
  });

  it("5년 이내 10대 중대질병", () => {
    const r = run([visit("2023-05-01", { kcd: "C18.9", disease: "결장암" })]);
    expect(r.general.y5.categories.critical).toMatchObject({
      hit: true,
      count: 1,
      diseases: ["암"],
      status: "HIT",
    });
    expect(r.general.y5.categories.critical.items[0]?.critical).toEqual(["암"]);
    expect(r.summary.criticalDiseases).toEqual(["암"]);
    expect(r.flags.criticalDisease5y.hit).toBe(true);
    expect(r.flags.criticalDisease10y).toMatchObject({
      hit: true,
      status: "HIT",
      needsManualCheck: true,
      badgeText: "해당 · 5년까지만 확인",
    });
  });

  it("고혈압은 includeOptionalDiseases 일 때만 중대질병", () => {
    const rows = [visit("2023-05-01", { kcd: "I10", disease: "고혈압" })];
    expect(run(rows).general.y5.categories.critical.hit).toBe(false);
    expect(
      run(rows, { includeOptionalDiseases: true }).general.y5.categories
        .critical.diseases,
    ).toEqual(["고혈압"]);
  });

  it("코드 없이 상병명으로만 본 중대질병은 경고를 남긴다", () => {
    const r = run([
      { date: "2023-05-01", institution: "테스트병원", disease: "위암" },
    ]);
    expect(r.general.y5.categories.critical.matches[0]).toMatchObject({
      via: "name",
    });
    expect(warningCodes(r)).toEqual(
      expect.arrayContaining(["CRITICAL_BY_NAME", "NO_KCD"]),
    );
  });

  it("창을 걸친 입원은 자동 판정에서 빠지고 boundaryOverlaps 로 나온다", () => {
    const r = run([stay("2025-12-25", 12)], { asOfDate: "2026-03-31" });
    expect(r.general.m3.windowStart).toBe("2025-12-31");
    expect(r.general.m3.hit).toBe(false);
    expect(r.boundaryOverlaps).toEqual([
      expect.objectContaining({
        period: "m3",
        row: 1,
        date: "2025-12-25",
        endDate: "2026-01-05",
      }),
    ]);
    expect(warningCodes(r)).toContain("BOUNDARY_OVERLAP");
    expect(r.customerCheckItems.map((i) => i.id)).toContain("boundary-overlap");
    expect(r.general.y5.categories.inpatient.hit).toBe(true);
  });

  it("미래 날짜·못 읽는 날짜는 판정에서 빼고 알린다", () => {
    const r = run([visit("2026-12-02"), visit("모름"), visit("2026-11-30")]);
    expect(r.summary).toMatchObject({
      totalRecords: 3,
      usableRecords: 1,
      futureRecords: 1,
      invalidDateRecords: 1,
      dateFrom: "2026-11-30",
      dateTo: "2026-11-30",
    });
    expect(r.general.m3.count).toBe(1);
    expect(warningCodes(r)).toEqual(
      expect.arrayContaining(["FUTURE_DATE", "BAD_DATE"]),
    );
  });

  it("기준일 — 여러 모양을 받고, 못 읽으면 오늘 + BAD_AS_OF_DATE", () => {
    expect(run([], { asOfDate: "2024.02.29" }).asOfDate).toBe("2024-02-29");
    expect(
      run([], { asOfDate: new Date("2026-03-31T03:00:00Z") }).asOfDate,
    ).toBe("2026-03-31");
    expect(run([], { asOfDate: "2024-02-29" }).general.y1.windowStart).toBe(
      "2023-02-28",
    );
    expect(run([], { asOfDate: "2024-05-31" }).general.m3.windowStart).toBe(
      "2024-02-29",
    );
    const bad = run([], { asOfDate: "언젠가" });
    expect(bad.asOfDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(warningCodes(bad)).toContain("BAD_AS_OF_DATE");
  });
});

describe("D) 간편고지 3종 — 일반고지와의 차이", () => {
  it("외래 진찰 한 건: 일반고지 3개월은 해당, 간편고지 3개월은 아님", () => {
    const r = run([visit("2026-11-10")]);
    expect(r.general.m3.hit).toBe(true);
    for (const { id } of SIMPLIFIED_PRODUCTS) {
      expect(r.simplified[id].questions.q3m.hit).toBe(false);
      expect(r.simplified[id].verdict["3개월"]).toBe("X");
      expect(r.simplified[id].needsDisclosure).toBe(false);
    }
    expect(r.summary.generalHit).toBe(true);
    expect(r.summary.simplifiedHit).toEqual([]);
  });

  it("3개월 이내 투약도 간편고지는 묻지 않는다", () => {
    const r = run([
      {
        date: "2026-11-10",
        institution: "테스트약국",
        drug: "테스트정",
        medicationDays: 7,
      },
    ]);
    expect(r.general.m3.medication.hit).toBe(true);
    expect(r.simplified["3-5-5"].questions.q3m.hit).toBe(false);
  });

  it.each([
    ["입원", stay("2026-11-10", 2)],
    ["수술", visit("2026-11-10", { surgeryName: "용종절제술" })],
    ["추가검사 소견", visit("2026-11-10", { memo: "추가검사 필요" })],
  ])("3개월 이내 %s 은 간편고지도 해당", (_label, row) => {
    const r = run([row]);
    expect(r.simplified["3-2-5"].questions.q3m).toMatchObject({
      hit: true,
      status: "HIT",
    });
    expect(r.simplified["3-2-5"].verdict["3개월"]).toBe("O");
  });

  it("3년 전 입원: 3-2-5 는 X, 3-5-5·3-10-5 는 O", () => {
    const r = run([stay("2023-06-01", 3)]);
    expect(r.simplified["3-2-5"].verdict).toEqual({
      "3개월": "X",
      "2년": "X",
      "5년중대질병": "X",
    });
    expect(r.simplified["3-2-5"].verdictText).toBe(
      "3개월 X · 2년 X · 5년 중대질병 X",
    );
    expect(r.simplified["3-5-5"].verdictText).toBe(
      "3개월 X · 5년 O · 5년 중대질병 X",
    );
    expect(r.simplified["3-10-5"].verdictText).toBe(
      "3개월 X · 10년 O · 5년 중대질병 X",
    );
    expect(r.summary.simplifiedHit).toEqual(["3-5-5", "3-10-5"]);
    expect(r.summary.headline).toBe(
      "일반고지 5년 해당 / 간편고지 3-5-5·3-10-5 해당",
    );
  });

  it.each([
    ["3-2-5", 2, "2024-12-01"],
    ["3-5-5", 5, "2021-12-01"],
    ["3-10-5", 10, "2016-12-01"],
  ] as const)(
    "%s 의 %i년 입원·수술 — 당일 포함, 하루 전 제외",
    (id, years, start) => {
      const on = run([stay(start, 2)]).simplified[id];
      expect(on).toMatchObject({ id, admissionYears: years, criticalYears: 5 });
      expect(on.questions.qAdmission).toMatchObject({
        months: years * 12,
        windowStart: start,
        hit: true,
      });
      const dayBefore = new Date(Date.parse(start) - 86_400_000)
        .toISOString()
        .slice(0, 10);
      expect(
        run([stay(dayBefore, 1)]).simplified[id].questions.qAdmission.hit,
      ).toBe(false);
    },
  );

  it("5년 이내 중대질병은 3종 모두 묻는다", () => {
    const r = run([
      visit("2023-05-01", { kcd: "I21.0", disease: "급성심근경색" }),
    ]);
    for (const { id } of SIMPLIFIED_PRODUCTS) {
      expect(r.simplified[id].questions.qCritical.hit).toBe(true);
      expect(r.simplified[id].verdict["5년중대질병"]).toBe("O");
    }
  });
});

describe("G) 출력 구조 · 안전", () => {
  const rows = [
    visit("2026-11-10"),
    stay("2023-06-01", 9),
    visit("2026-06-01", { kcd: "M54.5", disease: "요통" }),
    visit("2026-06-08", { kcd: "M54.5", disease: "요통" }),
    {
      date: "2026-08-01",
      institution: "테스트약국",
      drug: "테스트정",
      medicationDays: 30,
    },
  ];

  it("스펙의 결과 모양을 갖춘다", () => {
    const { parse, result } = analyze(rows, { asOfDate: AS_OF });
    expect(Object.keys(result).sort()).toEqual(
      [
        "asOfDate",
        "boundaryOverlaps",
        "customerCheckItems",
        "dataCoverage",
        "flags",
        "general",
        "meta",
        "simplified",
        "standardDisclaimer",
        "summary",
        "warnings",
      ].sort(),
    );
    expect(Object.keys(result.general)).toEqual(["m3", "y1", "y5"]);
    expect(Object.keys(result.simplified)).toEqual([
      "3-2-5",
      "3-5-5",
      "3-10-5",
    ]);
    expect(Object.keys(result.flags).sort()).toEqual(
      [
        "consult3m",
        "medication3m",
        "recheck1y",
        "hospitalization5y",
        "surgery5y",
        "cesarean5y",
        "treatment7d5y",
        "medication30d5y",
        "criticalDisease5y",
        "criticalDisease10y",
      ].sort(),
    );
    expect(Object.keys(result.general.y5.categories).sort()).toEqual(
      [
        "critical",
        "inpatient",
        "medication30d",
        "surgery",
        "treatment7d",
      ].sort(),
    );
    expect(result.meta).toBe(parse.meta);
    expect(result.summary).toMatchObject({
      version: "0.3.0",
      totalRecords: 5,
      usableRecords: 5,
      medicalRecords: 4,
      medicationRecords: 1,
      institutions: ["테스트병원", "테스트약국"],
      kcdCodes: ["J18.9", "J20.9", "M54.5"],
      needsManualCheck: true,
      policyWordingCheckRequired: true,
      medication30dSingle: 1,
    });
    const item = result.general.y5.items[0];
    expect(Object.keys(item ?? {}).sort()).toEqual(
      [
        "row",
        "date",
        "endDate",
        "institution",
        "category",
        "visitType",
        "kcd",
        "diseases",
        "drugs",
        "days",
        "cesarean",
        "critical",
        "text",
      ].sort(),
    );
  });

  it("레코드 배열만 넘겨도 판정한다", () => {
    const { records } = parseHiraRecords(rows);
    const r = evaluateDisclosure(records, { asOfDate: AS_OF });
    expect(r.meta).toBeNull();
    expect(r.general.m3.hit).toBe(true);
  });

  it("입력을 바꾸지 않는다", () => {
    const deepFreeze = <T>(value: T): T => {
      if (typeof value === "object" && value !== null) {
        Object.values(value).forEach(deepFreeze);
        Object.freeze(value);
      }
      return value;
    };
    const input = deepFreeze(structuredClone(rows));
    const parsed = parseHiraRecords(input);
    expect(input).toEqual(rows);
    const snapshot = structuredClone(parsed);
    deepFreeze(parsed);
    const result = evaluateDisclosure(parsed, { asOfDate: AS_OF });
    expect(parsed).toEqual(snapshot);
    result.general.y5.items[0]?.kcd.push("X99");
    expect(parsed).toEqual(snapshot);
  });

  it("같은 입력·같은 기준일이면 항상 같은 결과", () => {
    expect(run(rows)).toEqual(run(rows));
    expect(JSON.stringify(run(rows))).toBe(JSON.stringify(run(rows)));
  });

  it("고정 안내문이 결과와 고객 확인 항목에 그대로 나간다", () => {
    const r = run([]);
    expect(r.standardDisclaimer).toBe(STANDARD_DISCLAIMER);
    expect(r.customerCheckItems[0]).toMatchObject({
      id: "standard-disclaimer",
      fixed: true,
      severity: "info",
      text: STANDARD_DISCLAIMER,
    });
  });

  it("고정 안내문은 한 글자도 다르지 않다", () => {
    expect(STANDARD_DISCLAIMER).toBe(
      "심평원 조회자료는 참고용이며 고지대상·가입 가능 여부를 확정하지 않습니다. 피보험자 본인은 청약서 질문에 따라 조회자료에 없는 이력까지 확인해 사실대로 답변·정정해 주세요. 자동정리 결과나 설계사에게 구두로 알린 내용은 청약서 고지를 대신하지 않습니다. 불명확하면 보험사에 확인하세요.",
    );
  });

  it("결과에 개인식별 값이 남지 않는다", () => {
    const { result } = analyze(
      "진료일,병원명,상병코드,환자명,주민등록번호\n2026-11-10,테스트병원,J20.9,고객A,******-*******",
      { asOfDate: AS_OF },
    );
    expect(result.meta?.droppedColumns).toEqual(["환자명", "주민등록번호"]);
    expect(warningCodes(result)).toContain("PII_COLUMNS_DROPPED");
    expect(JSON.stringify(result)).not.toContain("고객A");
    expect(JSON.stringify(result)).not.toContain("******");
  });

  it("모듈 코드에 네트워크·저장소·파일·시계·난수 접근이 없다", () => {
    // 이 폴더의 모든 소스를 글자로 읽는다(Vite 가 빌드 때 풀어 주는 glob — 실행 중 파일 접근이 아니다).
    const sources = Object.entries(
      import.meta.glob("./*.ts", {
        query: "?raw",
        import: "default",
        eager: true,
      }),
    ).filter(([file]) => !file.endsWith(".test.ts"));
    expect(sources.map(([file]) => file)).toEqual(
      expect.arrayContaining([
        "./parse.ts",
        "./engine.ts",
        "./evaluate.ts",
        "./kcd.ts",
        "./messages.ts",
        "./index.ts",
      ]),
    );
    const banned = [
      "fetch(",
      "XMLHttpRequest",
      "WebSocket",
      "sendBeacon",
      "localStorage",
      "sessionStorage",
      "indexedDB",
      "require(",
      "node:fs",
      "https://",
      "http://",
      "Date.now(",
      "new Date()",
      "Math.random",
      "setTimeout",
      "setInterval",
    ];
    for (const [file, source] of sources)
      for (const word of banned)
        expect(source.includes(word), `${file} 에 ${word}`).toBe(false);
  });
});

describe("H) 데이터 조회 한계 — 5년·청구 3개월·약 1년 / 0건·10년 비확정", () => {
  it("기준일로부터의 조회 범위", () => {
    const { dataCoverage } = run([], { asOfDate: "2026-03-31" });
    expect(dataCoverage).toMatchObject({
      asOfDate: "2026-03-31",
      medical: {
        label: "내 진료정보 열람",
        lookbackYears: 5,
        coverageStart: "2021-03-31",
        claimDelayMonths: 3,
        claimDelayCutoff: "2025-12-31",
      },
      medication: {
        label: "내가 먹는 약! 한눈에",
        lookbackYears: 1,
        coverageStart: "2025-03-31",
      },
      reasonCodes: [
        "HIRA_LOOKBACK_LIMIT",
        "CLAIM_DELAY",
        "NON_COVERED_MISSING",
        "MEDICATION_1Y_LIMIT",
      ],
      needsManualCheck: true,
    });
    expect(dataCoverage.summaryText).toContain("2021-03-31");
    expect(dataCoverage.medical.notes.length).toBeGreaterThan(0);
    expect(HIRA_DATA_LIMITS.medical.lookbackYears).toBe(5);
    expect(HIRA_DATA_LIMITS.medication.lookbackYears).toBe(1);
  });

  it("0건은 '없음'이 아니라 NONE_IN_COVERAGE", () => {
    const r = run([]);
    const none: Partial<Judgement> = {
      status: "NONE_IN_COVERAGE",
      hit: false,
      needsManualCheck: true,
      autoConfirmed: false,
      dataLimitationReason: ["CLAIM_DELAY", "NON_COVERED_MISSING"],
      badgeText: "조회자료 없음 · 확인 필요",
    };
    for (const j of [
      r.general.m3,
      r.general.y1,
      r.general.y5,
      r.general.y5.categories.inpatient,
      r.general.y5.categories.surgery,
      r.general.y5.categories.critical,
      r.flags.consult3m,
      r.flags.medication3m,
      r.flags.recheck1y,
      r.flags.hospitalization5y,
      r.flags.surgery5y,
      r.flags.cesarean5y,
      r.flags.criticalDisease5y,
    ])
      expect(j).toMatchObject(none);
    expect(r.general.m3.coverage).toEqual({
      medicalCoverageStart: "2021-12-01",
      claimDelayCutoff: "2026-09-01",
      beforeLookbackLimit: false,
      uncoveredFrom: null,
      uncoveredTo: null,
    });
    expect(r.general.m3.dataLimitationText).toContain("비급여");
    expect(r.general.m3.reviewNote).toContain("본인에게 확인");
    expect(r.simplified["3-5-5"].verdict["5년"]).toBe("X");
    expect(r.simplified["3-5-5"].questions.qAdmission.status).toBe(
      "NONE_IN_COVERAGE",
    );
    expect(r.summary.headline).toBe(
      "일반고지 조회자료 없음 · 확인 필요 / 간편고지 조회자료 없음 · 확인 필요",
    );
    expect(JSON.stringify(r)).not.toContain("해당 없음");
    expect(r.summary.needsManualCheck).toBe(true);
  });

  it("10년 창의 0건은 OUT_OF_COVERAGE — 조회 못 한 구간을 밝힌다", () => {
    const r = run([]);
    const q = r.simplified["3-10-5"].questions.qAdmission;
    expect(q).toMatchObject({
      months: 120,
      windowStart: "2016-12-01",
      hit: false,
      status: "OUT_OF_COVERAGE",
      needsManualCheck: true,
      autoConfirmed: false,
      badgeText: "조회 범위 밖 · 확인 필요",
      coverage: {
        medicalCoverageStart: "2021-12-01",
        beforeLookbackLimit: true,
        uncoveredFrom: "2016-12-01",
        uncoveredTo: "2021-11-30",
      },
    });
    expect(q.dataLimitationReason).toEqual(
      expect.arrayContaining([
        "HIRA_LOOKBACK_LIMIT",
        "CLAIM_DELAY",
        "NON_COVERED_MISSING",
      ]),
    );
    expect(q.reviewNote).toContain("2016-12-01 ~ 2021-11-30");
    expect(r.simplified["3-10-5"].verdict["10년"]).toBe("X");
    expect(r.simplified["3-10-5"].verdictDetail).toContainEqual(
      expect.objectContaining({
        key: "10년",
        verdict: "X",
        status: "OUT_OF_COVERAGE",
        badgeText: "조회 범위 밖 · 확인 필요",
      }),
    );
    expect(r.flags.criticalDisease10y.status).toBe("OUT_OF_COVERAGE");
    expect(warningCodes(r)).toContain("RECORD_COVERAGE_SHORT");
    expect(r.summary.dataLimitations).toEqual(
      expect.arrayContaining([
        "HIRA_LOOKBACK_LIMIT",
        "MEDICATION_1Y_LIMIT",
        "POLICY_WORDING",
      ]),
    );
  });

  it("5년 안쪽 기록만 있어도 10년 창은 '5년까지만 확인'", () => {
    const q = run([stay("2023-06-01", 3)]).simplified["3-10-5"].questions
      .qAdmission;
    expect(q).toMatchObject({
      hit: true,
      status: "HIT",
      needsManualCheck: true,
      autoConfirmed: false,
      badgeText: "해당 · 5년까지만 확인",
    });
    expect(q.dataLimitationReason).toContain("HIRA_LOOKBACK_LIMIT");
  });

  it("5년보다 앞선 기록이 자료에 있으면 10년 창에 걸린다", () => {
    const r = run([stay("2019-06-01", 3)]);
    expect(r.simplified["3-10-5"].verdict["10년"]).toBe("O");
    expect(r.simplified["3-5-5"].verdict["5년"]).toBe("X");
    expect(r.general.y5.categories.inpatient.hit).toBe(false);
  });

  it("5년·2년 창은 조회 범위 안이라 HIT 를 그대로 둔다", () => {
    const r = run([stay("2025-06-01", 3)]);
    for (const id of ["3-2-5", "3-5-5"] as const)
      expect(r.simplified[id].questions.qAdmission).toMatchObject({
        status: "HIT",
        needsManualCheck: false,
        badgeText: "해당",
      });
  });
});

describe("I) 7일 치료·30일 투약 REVIEW_NEEDED · 간편고지 상품 문항 차이", () => {
  const review = {
    status: "REVIEW_NEEDED",
    autoConfirmed: false,
    needsManualCheck: true,
    badgeText: "확인 필요 · 경계",
  };
  const backPain = (date: string, extra: Row = {}) =>
    visit(date, { kcd: "M54.5", disease: "요통", ...extra });

  it("기록이 없어도 7일·30일은 REVIEW_NEEDED", () => {
    const r = run([]);
    for (const j of [
      r.general.y5.categories.treatment7d,
      r.general.y5.categories.medication30d,
      r.flags.treatment7d5y,
      r.flags.medication30d5y,
    ]) {
      expect(j).toMatchObject({ ...review, hit: false });
      expect(j.reviewNote).toContain("본인에게 확인");
    }
  });

  it("7일 치료가 계산돼도 확정하지 않는다", () => {
    const r = run([backPain("2026-06-01"), backPain("2026-06-08")]);
    const t = r.general.y5.categories.treatment7d;
    expect(t).toMatchObject({ ...review, hit: true, count: 1 });
    expect(t.episodes[0]).toMatchObject({ days: 8, basis: "visit_span" });
    expect(t.dataLimitationReason).toContain("TREATMENT_7D_REVIEW");
    expect(r.flags.treatment7d5y).toMatchObject({ ...review, hit: true });
    // 합산으로만 걸렸으므로 5년 전체도 '해당'으로 확정하지 않는다.
    expect(r.general.y5).toMatchObject({ ...review, hit: true });
    const item = r.customerCheckItems.find(
      (i) => i.id === "general-y5-treatment7d",
    );
    expect(item).toMatchObject({
      needsManualCheck: true,
      status: "REVIEW_NEEDED",
      severity: "medium",
    });
    expect(item?.text).toContain(
      "실제로 계속 치료받았는지 본인에게 확인해 주세요",
    );
  });

  it("treatmentGapDays 옵션", () => {
    const rows = [backPain("2026-06-01"), backPain("2026-06-10")];
    expect(run(rows).general.y5.categories.treatment7d.hit).toBe(false);
    expect(
      run(rows, { treatmentGapDays: 10 }).general.y5.categories.treatment7d.hit,
    ).toBe(true);
  });

  it("30일 투약 세 갈래를 나눠 돌려주고 확정하지 않는다", () => {
    const rx = (
      date: string,
      drug: string,
      days: number,
      kcd: string,
    ): Row => ({
      date,
      institution: "테스트약국",
      drug,
      medicationDays: days,
      kcd,
    });
    const r = run([
      rx("2026-08-01", "테스트정A", 30, "K21"),
      rx("2026-05-01", "테스트정B", 15, "E78"),
      rx("2026-05-16", "테스트정B", 15, "J30"),
      rx("2026-02-01", "테스트정C", 20, "I10"),
      rx("2026-07-01", "테스트정D", 15, "I10"),
    ]);
    const m = r.general.y5.categories.medication30d;
    expect(m).toMatchObject({ ...review, hit: true, count: 3 });
    expect(m.single.map((f) => f.basis)).toEqual(["single_prescription_days"]);
    expect(m.accumulated.map((f) => f.basis)).toEqual([
      "prescription_days_chain",
    ]);
    expect(m.sameDisease.map((f) => f.basis)).toEqual([
      "same_disease_days_sum",
    ]);
    expect(m.dataLimitationReason).toEqual(
      expect.arrayContaining(["MEDICATION_30D_REVIEW", "MEDICATION_1Y_LIMIT"]),
    );
    expect(r.flags.medication30d5y).toMatchObject({
      ...review,
      hit: true,
      single: true,
      accumulated: true,
      sameDisease: true,
      pharmacyVisits: false,
    });
    expect(r.summary).toMatchObject({
      medication30dSingle: 1,
      medication30dChain: 1,
      medication30dSameDisease: 1,
      medication30dPharmacyVisits: 0,
    });
    const item = r.customerCheckItems.find(
      (i) => i.id === "general-y5-medication30d",
    );
    expect(item).toMatchObject({
      needsManualCheck: true,
      status: "REVIEW_NEEDED",
    });
    expect(item?.text).toContain(
      "실제로 계속 복용했는지 본인에게 확인해 주세요",
    );
  });

  it("medicationGapDays 옵션", () => {
    const rx = (date: string, kcd: string): Row => ({
      date,
      institution: "테스트약국",
      drug: "테스트정",
      medicationDays: 15,
      kcd,
    });
    const rows = [rx("2026-01-01", "I10"), rx("2026-03-01", "E11")];
    expect(run(rows).flags.medication30d5y.accumulated).toBe(false);
    expect(
      run(rows, { medicationGapDays: 45 }).flags.medication30d5y.accumulated,
    ).toBe(true);
  });

  it("기본진료만 있을 때 같은 병으로 약국 조제 3회면 30일 투약 확인 필요", () => {
    const csv = [
      "순번,진료시작일,병·의원(약국),진단과,입원/외래,주상병코드,주상병명,내원일수",
      ...["2026-03-02", "2026-05-04", "2026-07-06"].flatMap((d, i) => [
        `${i * 2 + 1},${d},테스트병원,내과,외래,AI109,본태성 고혈압,1`,
        `${i * 2 + 2},${d},테스트약국,,외래,$,해당없음,1`,
      ]),
    ].join("\n");
    const { result } = analyze(csv, { asOfDate: AS_OF });
    const m = result.general.y5.categories.medication30d;
    expect(m).toMatchObject({ ...review, hit: true });
    expect(m.pharmacyVisits[0]).toMatchObject({
      key: "I10",
      count: 3,
      basis: "pharmacy_visit_count",
    });
    expect(result.flags.medication30d5y.pharmacyVisits).toBe(true);
    expect(result.summary.medication30dPharmacyVisits).toBe(1);
  });

  it("간편고지 3종 모두 상품별 청약서 문항 확인이 필요하다", () => {
    for (const rows of [[], [stay("2026-11-10", 3)]]) {
      const r = run(rows);
      expect(r.summary.policyWordingCheckRequired).toBe(true);
      for (const { id } of SIMPLIFIED_PRODUCTS) {
        const s = r.simplified[id];
        expect(s.policyWordingCheckRequired).toBe(true);
        expect(s.policyWordingNote).toContain("상품별 청약서 문항 확인 필요");
        expect(s.mappingAssumption).toContain(
          `${s.admissionYears}년 이내 입원·수술`,
        );
        expect(s.verdictDetail).toHaveLength(3);
        for (const q of Object.values(s.questions))
          expect(q.dataLimitationReason).toContain("POLICY_WORDING");
      }
    }
  });

  it("고객 확인 항목 — 입원·수술·중대질병은 high 이고 문안 칸을 갖는다", () => {
    const r = run([
      stay("2023-06-01", 9),
      stay("2024-06-01", 2),
      visit("2024-05-01", { surgeryName: "충수절제술" }),
    ]);
    const inpatient = r.customerCheckItems.find(
      (i) => i.id === "general-y5-inpatient",
    );
    expect(inpatient).toMatchObject({
      severity: "high",
      status: "HIT",
      rows: [1, 2],
      dates: ["2023-06-01", "2024-06-01"],
      messageFields: {
        itemLabel: "입원",
        period: "2021-12-01 ~ 2026-12-01",
        count: 2,
      },
    });
    expect(r.customerCheckItems.map((i) => i.id)).toEqual([
      "standard-disclaimer",
      "general-y5-inpatient",
      "general-y5-surgery",
      "general-y5-treatment7d",
      "data-coverage",
    ]);
  });
});
