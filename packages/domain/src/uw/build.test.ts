import { parseDelimited } from "../tabular";
import { buildPack, PACK_COLUMNS, packTemplateCsv } from "./build";
import { productQuestions } from "./questions";
import { samplePack } from "./samplePack";

const HEADER = [...PACK_COLUMNS];
const row = (over: Partial<Record<(typeof PACK_COLUMNS)[number], unknown>>) =>
  HEADER.map((h) => over[h] ?? "");
const base = {
  보험사: "가상손보",
  상품명: "가상 간편건강보험(26.12)",
  심사형: "간편 3.5.5",
};
const meta = { month: "2026-12", title: "12월 상품표" };

describe("상품표 → 자료팩", () => {
  it("보험사별 파일을 합쳐 자료팩을 만들고 파일별 상품 수를 알려 준다", () => {
    const { pack, errors, counts } = buildPack(meta, [
      {
        name: "가상손보.csv",
        rows: [
          HEADER,
          row({
            ...base,
            보장: "일반암 진단비=3000; 질병수술비=30",
            월보험료: "98,000",
            보험료기준: "50세 남",
            최소나이: 30,
            최대나이: "80세",
            성별: "공통",
          }),
        ],
      },
      {
        name: "가상생명.csv",
        rows: [
          ["12월 상품표"],
          HEADER,
          row({
            보험사: "가상생명",
            상품명: "가상 암보험",
            심사형: "일반",
            성별: "여",
          }),
        ],
      },
    ]);
    expect(errors).toEqual([]);
    expect(counts).toEqual([
      { file: "가상손보.csv", products: 1 },
      { file: "가상생명.csv", products: 1 },
    ]);
    expect(pack).toMatchObject({
      schema: "uw-pack/1",
      month: "2026-12",
      sample: false,
    });
    expect(pack!.products[0]).toMatchObject({
      coverages: ["일반암 진단비=3000", "질병수술비=30"],
      price: { monthly: 98_000, basis: "50세 남" },
      ageMin: 30,
      ageMax: 80,
      gender: "",
    });
    expect(pack!.products[1]).toMatchObject({ gender: "F", price: undefined });
  });

  it("오류가 하나라도 있으면 자료팩을 만들지 않고, 파일·행·이유를 알려 준다", () => {
    const { pack, errors } = buildPack(meta, [
      {
        name: "가상손보.csv",
        rows: [
          HEADER,
          row(base),
          row({ ...base, 상품명: "질문 오류", 질문: "5년:모름" }),
          row({ ...base, 상품명: "심사형 오류", 심사형: "특별심사" }),
          row({ ...base, 상품명: "", 심사형: "일반" }),
          row({ ...base, 상품명: "가상 간편건강보험(27.01)" }),
          row({ ...base, 상품명: "성별 오류", 성별: "모름" }),
        ],
      },
    ]);
    expect(pack).toBeNull();
    expect(errors.map((e) => e.row)).toEqual([3, 4, 5, 6, 7]);
    expect(errors[0]!.message).toContain("5년:모름");
    expect(errors[3]!.message).toContain("같은 상품");
  });

  it("머리글이 없거나 상품이 없거나 기준월이 틀리면 만들지 않는다", () => {
    expect(
      buildPack(meta, [{ name: "x.csv", rows: [["가", "나"]] }]).errors[0],
    ).toMatchObject({ file: "x.csv", row: 0 });
    expect(
      buildPack(meta, [{ name: "x.csv", rows: [HEADER] }]).pack,
    ).toBeNull();
    expect(
      buildPack({ month: "26-12" }, [
        { name: "x.csv", rows: [HEADER, row(base)] },
      ]).pack,
    ).toBeNull();
  });

  it("내려받는 양식을 그대로 올리면 자료팩이 된다", () => {
    const { pack, errors } = buildPack(meta, [
      { name: "양식.csv", rows: parseDelimited(packTemplateCsv()) },
    ]);
    expect(errors).toEqual([]);
    expect(pack!.products[0]).toMatchObject({
      allow: "당뇨병",
      questions: "5년:질병=고혈압",
      price: { monthly: 98_000 },
    });
  });

  it("예시 자료는 형식에 맞고 모든 상품의 질문을 읽을 수 있다", () => {
    const pack = samplePack("2026-12");
    expect(pack.sample).toBe(true);
    expect(pack.products.length).toBeGreaterThanOrEqual(5);
    for (const p of pack.products)
      expect(productQuestions(p).length).toBeGreaterThan(0);
  });
});
