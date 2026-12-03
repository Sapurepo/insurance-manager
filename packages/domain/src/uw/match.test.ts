import { parseHiraRecords } from "../disclosure";
import { evalQuestion, matchProduct, matchProducts } from "./match";
import { uwPackSchema, type UwProduct } from "./pack";
import { parseQuestions } from "./questions";

const TODAY = "2026-12-02";

const records = (lines: string[]) =>
  parseHiraRecords(
    [
      "진료시작일,병·의원(약국),입원/외래,주상병코드,상병명,진료종료일,총 투약일수",
      ...lines,
    ].join("\n"),
  ).records;

const q = (dsl: string) => parseQuestions(dsl)[0]!;
const product = (over: Partial<UwProduct>): UwProduct =>
  uwPackSchema.parse({
    schema: "uw-pack/1",
    month: "2026-12",
    products: [
      { insurer: "가상손보", name: "가상 건강보험", uw: "간편 3.5.5", ...over },
    ],
  }).products[0]!;

const OUTPATIENT = "2026-10-10,테스트의원,외래,J20.9,급성기관지염,,";
const INPATIENT_3Y = "2023-05-01,테스트병원,입원,J18.9,폐렴,2023-05-10,";
const HYPERTENSION = "2026-11-01,테스트의원,외래,I10,고혈압,,";
const ANGINA_4Y = "2022-12-10,테스트병원,외래,I20.9,협심증,,";

describe("질문 하나 판정", () => {
  it("진찰소견 — 재검·입원·수술이면 해당, 그냥 진찰이면 확인 필요", () => {
    expect(
      evalQuestion(q("3개월:진찰소견"), records([OUTPATIENT]), TODAY).answer,
    ).toBe("?");
    expect(
      evalQuestion(
        q("3개월:진찰소견"),
        records(["2026-11-01,테스트병원,입원,K35.9,충수염,2026-11-03,"]),
        TODAY,
      ).answer,
    ).toBe("O");
    expect(
      evalQuestion(q("3개월:진찰소견"), records([INPATIENT_3Y]), TODAY).answer,
    ).toBe("X");
  });

  it("입원·수술은 기간 안에 있으면 해당, 기간이 다르면 달라진다", () => {
    const r = records([INPATIENT_3Y]);
    expect(evalQuestion(q("2년:입원수술"), r, TODAY).answer).toBe("X");
    expect(evalQuestion(q("5년:입원수술"), r, TODAY)).toMatchObject({
      answer: "O",
      rows: [1],
    });
  });

  it("질병 — 묶음(6대)·병명·코드 범위로 찾는다", () => {
    const r = records([ANGINA_4Y, HYPERTENSION]);
    expect(evalQuestion(q("5년:질병=6대"), r, TODAY)).toMatchObject({
      answer: "O",
      rows: [1],
    });
    expect(evalQuestion(q("5년:질병=고혈압"), r, TODAY).rows).toEqual([2]);
    expect(evalQuestion(q("5년:질병=암"), r, TODAY).answer).toBe("X");
    expect(
      evalQuestion(q("5년:질병=급성기관지염"), records([OUTPATIENT]), TODAY)
        .answer,
    ).toBe("O");
  });

  it("7일 치료·30일 투약은 걸려도 확정하지 않고 확인 필요", () => {
    const stay = records(["2024-03-01,테스트병원,입원,J18.9,폐렴,2024-03-10,"]);
    expect(evalQuestion(q("5년:7일치료"), stay, TODAY).answer).toBe("?");
    const drug = records(["2026-06-22,테스트약국,약국,I10,고혈압,,90"]);
    expect(evalQuestion(q("5년:30일투약"), drug, TODAY).answer).toBe("?");
    expect(
      evalQuestion(q("5년:7일치료"), records([OUTPATIENT]), TODAY).answer,
    ).toBe("X");
  });

  it("조회 범위(진료 5년)를 넘는 질문은 본인 확인 안내를 붙인다", () => {
    const res = evalQuestion(q("10년:입원수술"), records([OUTPATIENT]), TODAY);
    expect(res.answer).toBe("X");
    expect(res.note).toContain("5년 넘는 기간은 심평원 자료에 없어요");
    expect(
      evalQuestion(q("5년:입원수술"), records([OUTPATIENT]), TODAY).note,
    ).not.toContain("심평원 자료에 없어요");
  });
});

describe("상품 판정", () => {
  it("하나라도 해당이면 고지 해당, 확인만 있으면 확인 필요, 없으면 가입 가능(예상)", () => {
    const simple = product({ uw: "간편 3.5.5" });
    expect(
      matchProduct(simple, records([INPATIENT_3Y]), { asOfDate: TODAY })
        .verdict,
    ).toBe("disclose");
    expect(
      matchProduct(simple, records([OUTPATIENT]), { asOfDate: TODAY }).verdict,
    ).toBe("review");
    expect(matchProduct(simple, records([]), { asOfDate: TODAY }).verdict).toBe(
      "eligible",
    );
  });

  it("같은 기록도 심사형에 따라 결과가 다르다 — 3년 전 입원: 3.2.5 는 통과, 3.5.5 는 고지 해당", () => {
    const r = records([INPATIENT_3Y]);
    expect(
      matchProduct(product({ uw: "간편 3.2.5" }), r, { asOfDate: TODAY })
        .verdict,
    ).toBe("eligible");
    expect(
      matchProduct(product({ uw: "간편 3.5.5" }), r, { asOfDate: TODAY })
        .verdict,
    ).toBe("disclose");
  });

  it("상품에 따로 적은 질문이 더해진다", () => {
    const r = records(["2025-01-10,테스트의원,외래,I10,고혈압,,"]);
    expect(matchProduct(product({}), r, { asOfDate: TODAY }).verdict).toBe(
      "eligible",
    );
    expect(
      matchProduct(product({ questions: "5년:질병=고혈압" }), r, {
        asOfDate: TODAY,
      }).verdict,
    ).toBe("disclose");
  });

  it("허용 병명 — 그 병 기록만 있으면 이 상품 판정에서 뺀다", () => {
    const r = records(["2026-11-01,테스트병원,입원,I10,고혈압,2026-11-03,"]);
    expect(matchProduct(product({}), r, { asOfDate: TODAY }).verdict).toBe(
      "disclose",
    );
    expect(
      matchProduct(product({ allow: "고혈압" }), r, { asOfDate: TODAY })
        .verdict,
    ).toBe("eligible");
    // 다른 병이 같이 있으면 빼지 않는다
    const mixed = records([
      "2026-11-01,테스트병원,입원,K35.9,충수염,2026-11-03,",
    ]);
    expect(
      matchProduct(product({ allow: "고혈압" }), mixed, { asOfDate: TODAY })
        .verdict,
    ).toBe("disclose");
  });

  it("보험나이·성별이 맞지 않으면 질문을 보지 않고 뺀다", () => {
    const p = product({ ageMin: 30, ageMax: 80, gender: "F" });
    expect(matchProduct(p, [], { asOfDate: TODAY, gender: "M" })).toMatchObject(
      { verdict: "excluded", questions: [] },
    );
    // 1997-06-01 생: 만 29세지만 생일에서 6개월이 지나 보험나이 30세
    expect(
      matchProduct(p, [], {
        asOfDate: TODAY,
        gender: "F",
        birthDate: "1997-06-01",
      }).verdict,
    ).toBe("eligible");
    expect(
      matchProduct(p, [], {
        asOfDate: TODAY,
        gender: "F",
        birthDate: "1997-06-03",
      }),
    ).toMatchObject({
      verdict: "excluded",
      excludedReason: expect.stringContaining("보험나이 29세"),
    });
    // 생년월일·성별을 모르면 나이·성별로 빼지 않는다
    expect(matchProduct(p, [], { asOfDate: TODAY }).verdict).toBe("eligible");
  });

  it("자료팩 전체를 판정해 가입 가능 → 확인 필요 → 고지 해당 → 대상 밖 순으로, 자료팩 질병 묶음이 우선", () => {
    const pack = uwPackSchema.parse({
      schema: "uw-pack/1",
      month: "2026-12",
      diseaseSets: { 특정병: ["J18"] },
      products: [
        { insurer: "가상손보", name: "A", uw: "간편 3.5.5" },
        { insurer: "가상손보", name: "B", uw: "간편 3.2.5" },
        {
          insurer: "가상손보",
          name: "C",
          uw: "간편 3.0.5",
          questions: "5년:질병=특정병",
        },
        { insurer: "가상손보", name: "D", uw: "간편 3.2.5", gender: "F" },
      ],
    });
    const out = matchProducts(pack, records([INPATIENT_3Y]), {
      asOfDate: TODAY,
      gender: "M",
    });
    expect(out.map((m) => `${m.product.name}:${m.verdict}`)).toEqual([
      "B:eligible",
      "A:disclose",
      "C:disclose",
      "D:excluded",
    ]);
  });
});
