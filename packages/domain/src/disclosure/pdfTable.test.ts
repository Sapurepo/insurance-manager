import { parseHiraRecords } from "./parse";
import { type PdfPage, type PdfTextItem, tableFromPdf } from "./pdfTable";

// 가명 좌표 자료로 심평원 PDF 의 모양을 흉내 낸다: 글자 하나씩 따로, 폭 5pt·높이 10pt.
const CH = 5;
const H = 10;
/** 글자를 하나씩 조각으로 만든다. 띄어쓰기는 한 글자 폭의 빈 간격으로만 남는다(조각 없음). */
const glyphs = (text: string, x: number, y: number): PdfTextItem[] =>
  [...text].flatMap((ch, i) =>
    ch === " " ? [] : [{ s: ch, x: x + i * CH, y, w: CH, h: H }],
  );

// 칸 시작 x: 순번 · 진료시작일 · 병·의원(약국) · 입원/외래 · 주상병코드 · 상병명 · 내원일수
const X = {
  no: 20,
  date: 50,
  inst: 120,
  type: 210,
  code: 260,
  name: 320,
  days: 470,
};

/** 3줄 머리글: 한 줄짜리는 가운데 줄에, "입원/"+"외래", "주상병"+"코드" 는 위아래로. */
const header = (y: number): PdfTextItem[] => [
  ...glyphs("순번", X.no, y),
  ...glyphs("진료시작일", X.date + 12, y), // 값(날짜)보다 좁은 머리글은 칸 가운데에 온다
  ...glyphs("병·의원(약국)", X.inst, y),
  ...glyphs("입원/", X.type, y + 6),
  ...glyphs("외래", X.type, y - 6),
  ...glyphs("주상병", X.code, y + 6),
  ...glyphs("코드", X.code, y - 6),
  ...glyphs("상병명", X.name, y),
  ...glyphs("내원일수", X.days, y),
];

const row = (
  y: number,
  v: {
    no: string;
    date: string;
    inst: string;
    type: string;
    code: string;
    name: string;
    days: string;
  },
) => [
  ...glyphs(v.no, X.no, y),
  ...glyphs(v.date, X.date, y),
  ...glyphs(v.inst, X.inst, y),
  ...glyphs(v.type, X.type, y),
  ...glyphs(v.code, X.code, y),
  ...glyphs(v.name, X.name, y),
  ...glyphs(v.days, X.days, y),
];

const noise = (): PdfTextItem[] => [
  ...glyphs("내 진료정보 열람", 200, 800),
  ...glyphs("2026-11-20 5:21 PM", 20, 780),
  ...glyphs("· 본 자료는 참고용입니다", 20, 40),
  ...glyphs("1/2", 280, 20),
  { s: "본인 외 열람금지", x: 150, y: 400, w: 200, h: 30, rotated: true },
];

const page1 = (): PdfPage => ({
  items: [
    ...noise(),
    ...header(740),
    ...row(700, {
      no: "1",
      date: "2026-10-10",
      inst: "테스트의원",
      type: "외래",
      code: "AJ209",
      name: "급성 기관지염",
      days: "1",
    }),
    // 긴 병명: 날짜 줄(660) 위아래로 두 줄에 퍼지고, 낱말 중간에서 줄이 바뀐다.
    ...row(660, {
      no: "2",
      date: "2026-09-01",
      inst: "테스트병원",
      type: "입원",
      code: "AJ189",
      name: "",
      days: "10",
    }),
    ...glyphs("상세불명의 폐렴 기", X.name, 666),
    ...glyphs("타 및 상세", X.name, 654),
    ...row(620, {
      no: "3",
      date: "2026-08-15",
      inst: "테스트약국",
      type: "외래",
      code: "$",
      name: "해당없음",
      days: "1",
    }),
  ],
});

const page2 = (): PdfPage => ({
  items: [
    ...noise(),
    ...header(740),
    ...row(700, {
      no: "4",
      date: "2026-07-01",
      inst: "테스트의원",
      type: "외래",
      code: "AI109",
      name: "고혈압",
      days: "1",
    }),
  ],
});

describe("심평원 PDF → 표", () => {
  it("3줄 머리글을 칸으로 합치고(위아래 낱말을 한 칸으로) 글자 조각을 낱말로 붙인다", () => {
    const table = tableFromPdf([page1()])!;
    expect(table.headers).toEqual([
      "순번",
      "진료시작일",
      "병·의원(약국)",
      "입원/외래",
      "주상병코드",
      "상병명",
      "내원일수",
    ]);
    expect(table.rows[0]).toEqual([
      "1",
      "2026-10-10",
      "테스트의원",
      "외래",
      "AJ209",
      "급성 기관지염",
      "1",
    ]);
  });

  it("날짜 줄 위아래로 퍼진 긴 병명을 그 행에 붙이고, 줄바꿈은 띄어쓰기 없이 잇는다", () => {
    const table = tableFromPdf([page1()])!;
    expect(table.rows).toHaveLength(3);
    expect(table.rows[1]![5]).toBe("상세불명의 폐렴 기타 및 상세");
    expect(table.rows[1]![1]).toBe("2026-09-01");
  });

  it("제목·출력 시각·안내문·쪽 번호·기울어진 워터마크는 버린다", () => {
    const text = JSON.stringify(tableFromPdf([page1()]));
    expect(text).not.toMatch(/열람금지|본 자료는|5:21|내 진료정보/);
  });

  it("다음 쪽의 같은 머리글은 건너뛰고 행을 이어 붙인다", () => {
    const table = tableFromPdf([page1(), page2()])!;
    expect(table.pages).toBe(2);
    expect(table.rows.map((r) => r[0])).toEqual(["1", "2", "3", "4"]);
  });

  it("복원한 표를 판정 엔진이 그대로 읽는다 — 양방(A) 접두 코드, 입원, 약국", () => {
    const table = tableFromPdf([page1(), page2()])!;
    const { records } = parseHiraRecords(table);
    expect(records.map((r) => r.kcd.join())).toEqual([
      "J20.9",
      "J18.9",
      "",
      "I10.9",
    ]);
    expect(records[1]).toMatchObject({
      date: "2026-09-01",
      institution: "테스트병원",
      visitType: "입원",
    });
    expect(records[2]!.pharmacy).toBe(true);
  });

  it("처방조제 머리글 — 아랫줄 낱말이 윗줄 두 칸에 나뉘어 걸려도 각 칸에 붙는다", () => {
    const y = 740;
    const table = tableFromPdf([
      {
        items: [
          ...glyphs("순번", 20, y),
          ...glyphs("진료시작일", 50, y),
          ...glyphs("약품명", 130, y),
          ...glyphs("1일", 300, y + 6),
          ...glyphs("투여횟수", 290, y - 6),
          ...glyphs("총", 370, y + 6),
          ...glyphs("투약일수", 355, y - 6),
          ...glyphs("1", 20, 700),
          ...glyphs("2026-06-22", 50, 700),
          ...glyphs("가상정 5밀리그램", 130, 700),
          ...glyphs("1", 305, 700),
          ...glyphs("90", 370, 700),
        ],
      },
    ])!;
    expect(table.headers).toEqual([
      "순번",
      "진료시작일",
      "약품명",
      "1일투여횟수",
      "총투약일수",
    ]);
    expect(table.rows[0]).toEqual([
      "1",
      "2026-06-22",
      "가상정 5밀리그램",
      "1",
      "90",
    ]);
    expect(parseHiraRecords(table).records[0]).toMatchObject({
      medicationDays: 90,
      category: "medication",
    });
  });

  it("머리글 바로 아래 첫 행에 머리글 낱말(외래)이 있어도 머리글로 삼키지 않는다", () => {
    const table = tableFromPdf([
      {
        items: [
          ...header(740),
          ...row(722, {
            no: "1",
            date: "2026-10-10",
            inst: "테스트의원",
            type: "외래",
            code: "AJ209",
            name: "급성 기관지염",
            days: "1",
          }),
        ],
      },
    ])!;
    expect(table.headers[3]).toBe("입원/외래");
    expect(table.rows).toHaveLength(1);
  });

  // 아래 셋은 실제 심평원 PDF(기본진료정보·처방조제정보)에서 잰 배치를 가명으로 옮긴 것이다.
  describe("실제 PDF 배치", () => {
    // 처방조제: 순번 · 진료시작일 · 약품명(값이 머리글보다 훨씬 넓고 왼쪽으로 뻗음) · 투여횟수|투약일수(머리글이 붙어 옴)
    const rxHeader = (y: number) => [
      ...glyphs("처방조제정보", 250, y + 60), // 표 제목 — 머리글 낱말(처방·조제)이 들어 있다
      ...glyphs("순번", 20, y),
      ...glyphs("진료시작일", 62, y),
      ...glyphs("약품명", 200, y),
      ...glyphs("1일", 302, y + 7),
      ...glyphs("총", 328, y + 7),
      ...glyphs("투여횟수투약일수", 300, y - 6),
    ];
    const rxRow = (y: number, no: string, drug: string[]) => [
      ...glyphs(no, 20, y),
      ...glyphs("2026-06-22", 50, y),
      // 약품명은 기준 줄을 가운데로 위아래에 퍼진다(줄 간격 10)
      ...drug.flatMap((line, i) =>
        glyphs(
          line,
          207 - ([...line].length * CH) / 2, // 칸 가운데 정렬
          y + ((drug.length - 1) / 2 - i) * 10,
        ),
      ),
      ...glyphs("1", 308, y),
      ...glyphs("30", 325, y),
    ];

    it("표 제목을 머리글로 삼지 않고, 붙어 온 머리글(투여횟수투약일수)을 두 칸으로 나눈다", () => {
      const table = tableFromPdf([
        { items: [...rxHeader(740), ...rxRow(700, "1", ["가상정"])] },
      ])!;
      expect(table.headers).toEqual([
        "순번",
        "진료시작일",
        "약품명",
        "1일투여횟수",
        "총투약일수",
      ]);
      expect(table.rows[0]).toEqual(["1", "2026-06-22", "가상정", "1", "30"]);
    });

    it("값이 머리글보다 훨씬 넓은 칸 — 칸 경계를 머리글이 아니라 글자가 지나가지 않는 빈틈으로 잡는다", () => {
      // 약품명 값이 날짜 머리글과 약품명 머리글의 중간(약 143)보다 왼쪽에서 시작한다.
      const long = "가상정오밀리그램(가상성분)_(5mg/1정)아주긴이름";
      const table = tableFromPdf([
        { items: [...rxHeader(740), ...rxRow(700, "1", [long])] },
      ])!;
      expect(table.rows[0]![1]).toBe("2026-06-22");
      expect(table.rows[0]![2]).toBe(long);
    });

    it("행을 꽉 채운 여러 줄 칸 — 행 사이 빈틈이 없으면 기준 줄 위아래 같은 수로 가른다", () => {
      // 5줄짜리 두 행이 줄 간격 그대로 맞붙어 있다(700±20, 650±20).
      const five = (tag: string) => [1, 2, 3, 4, 5].map((n) => `${tag}${n}`);
      const table = tableFromPdf([
        {
          items: [
            ...rxHeader(760),
            ...rxRow(700, "1", five("가")),
            ...rxRow(650, "2", five("나")),
            ...rxRow(610, "3", ["다1"]),
          ],
        },
      ])!;
      expect(table.rows.map((r) => r[2])).toEqual([
        "가1가2가3가4가5",
        "나1나2나3나4나5",
        "다1",
      ]);
    });
  });

  it("글자가 없거나 표 머리글이 없으면 null", () => {
    expect(tableFromPdf([{ items: [] }])).toBeNull();
    expect(
      tableFromPdf([{ items: glyphs("그냥 글자만 있는 문서", 20, 700) }]),
    ).toBeNull();
  });
});
