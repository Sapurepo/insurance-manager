import { monthsStale, parseCoverage, productKey, uwPackSchema } from "./pack";
import {
  parseQuestions,
  productQuestions,
  QuestionSyntaxError,
  templateQuestions,
} from "./questions";

describe("자료팩 형식", () => {
  const product = {
    insurer: "가상손보",
    name: "가상 간편건강보험(26.12)",
    uw: "간편 3.5.5",
  };

  it("필수 칸만 있어도 읽고 기본값을 채운다", () => {
    const pack = uwPackSchema.parse({
      schema: "uw-pack/1",
      month: "2026-12",
      products: [product],
    });
    expect(pack.sample).toBe(false);
    expect(pack.products[0]).toMatchObject({
      gender: "",
      coverages: [],
      questions: "",
      allow: "",
    });
  });

  it("형식이 다르면 거절한다", () => {
    expect(
      uwPackSchema.safeParse({
        schema: "uw-pack/2",
        month: "2026-12",
        products: [],
      }).success,
    ).toBe(false);
    expect(
      uwPackSchema.safeParse({
        schema: "uw-pack/1",
        month: "26-12",
        products: [],
      }).success,
    ).toBe(false);
    expect(
      uwPackSchema.safeParse({
        schema: "uw-pack/1",
        month: "2026-12",
        products: [{ ...product, insurer: " " }],
      }).success,
    ).toBe(false);
  });

  it("상품 열쇠는 판매월 표시를 빼서 다음 달에도 이어진다", () => {
    expect(productKey({ ...product, id: "" })).toBe(
      "가상손보|가상 간편건강보험|간편 3.5.5",
    );
    expect(
      productKey({ ...product, name: "가상 간편건강보험(27.01)", id: "" }),
    ).toBe(productKey({ ...product, id: "" }));
    expect(productKey({ ...product, id: "P-1" })).toBe("P-1");
  });

  it("기준월에서 지난 달 수", () => {
    expect(monthsStale("2026-12", "2026-12-31")).toBe(0);
    expect(monthsStale("2026-12", "2027-02-01")).toBe(2);
    expect(monthsStale("2027-01", "2026-12-02")).toBe(0);
  });

  it.each([
    ["일반암 진단비=3000", "일반암 진단비", 30_000_000],
    ["질병수술비=30만원", "질병수술비", 300_000],
    ["사망=50,000,000원", "사망", 50_000_000],
    ["상해사망=1억", "상해사망", 100_000_000],
    ["입원일당=0.5", "입원일당", 5_000],
    ["이름만 있는 보장", "이름만 있는 보장", 0],
  ])("보장 %s", (text, name, amount) => {
    expect(parseCoverage(text)).toEqual({ name, amount });
  });
});

describe("질문 표기법", () => {
  it("기간·종류·병명을 읽는다", () => {
    expect(
      parseQuestions("3개월:진찰소견 | 5년:질병=6대,고혈압 | 10년:입원수술"),
    ).toEqual([
      {
        months: 3,
        kind: "진찰소견",
        diseases: [],
        label: "3개월 이내 진찰·검사 소견(재검·추가검사)",
      },
      {
        months: 60,
        kind: "질병",
        diseases: ["6대", "고혈압"],
        label: "5년 이내 6대·고혈압 진단·치료",
      },
      {
        months: 120,
        kind: "입원수술",
        diseases: [],
        label: "10년 이내 입원·수술",
      },
    ]);
  });

  it.each([
    "5년",
    "5년:모름",
    "5년:질병",
    "5년:입원=암",
    "0년:입원",
    "다섯해:입원",
  ])("잘못된 질문 %s 은 알려 준다", (dsl) => {
    expect(() => parseQuestions(dsl)).toThrow(QuestionSyntaxError);
  });

  it("심사형 → 기본 질문", () => {
    expect(templateQuestions("간편 3.5.5")).toBe(
      "3개월:진찰소견 | 5년:입원수술 | 5년:질병=6대",
    );
    expect(templateQuestions("간편 3·10·5")).toBe(
      "3개월:진찰소견 | 10년:입원수술 | 5년:질병=6대",
    );
    expect(templateQuestions("간편 3.0.5")).toBe(
      "3개월:진찰소견 | 5년:질병=6대",
    );
    expect(parseQuestions(templateQuestions("일반"))).toHaveLength(7);
    expect(
      parseQuestions(templateQuestions("건강고지 5년")).at(-1),
    ).toMatchObject({ months: 60, kind: "입원수술" });
    expect(() => templateQuestions("특별심사")).toThrow(QuestionSyntaxError);
  });

  it("상품 질문 = 심사형 기본 + 상품에 적은 질문", () => {
    const qs = productQuestions({
      uw: "간편 3.5.5",
      questions: "5년:질병=고혈압",
    });
    expect(qs.map((q) => q.label)).toEqual([
      "3개월 이내 진찰·검사 소견(재검·추가검사)",
      "5년 이내 입원·수술",
      "5년 이내 6대 진단·치료",
      "5년 이내 고혈압 진단·치료",
    ]);
  });
});
