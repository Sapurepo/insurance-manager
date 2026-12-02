// 담보 분류 — 특약 이름의 낱말로 분야를 정한다.
// 보맵 내보내기 파일의 실제 특약명 130종을 보고 만들었다(보맵 자체 분류는 전부 "기타 보장"이라 쓸 수 없음).
// 위에서부터 처음 맞는 규칙이 이긴다. 순서가 뜻을 정하므로 바꿀 때 테스트(coverageCategory.test.ts)를 같이 본다.
//
// 대표 검토 반영(2026-12-02):
//  - 종수술비는 1~5종을 종별로 따로 합산한다. 종을 모두 더한 합계는 내지 않는다.
//  - 양성종양 종수술비(1~4종)는 종 체계가 달라 일반 종수술비와 섞지 않고 따로 종별로 본다.
//  - 암 담보는 진단·수술·입원·항암 치료·생활비로 모두 나눈다.
//  - "(실손)" 꼬리표가 붙은 배상·벌금은 실손의료비가 아니다.

export const COVERAGE_CATEGORIES = [
  "사망",
  "후유장해",
  "암 진단",
  "암 수술",
  "암 입원",
  "항암 치료",
  "암 생활비",
  "암 기타",
  "뇌혈관",
  "심장",
  "수술 1종",
  "수술 2종",
  "수술 3종",
  "수술 4종",
  "수술 5종",
  "양성종양 수술 1종",
  "양성종양 수술 2종",
  "양성종양 수술 3종",
  "양성종양 수술 4종",
  "수술",
  "입원",
  "실손의료비",
  "진단",
  "치료·통원",
  "운전자",
  "배상·재물",
  "납입면제",
  "주계약·기타",
] as const;

export type CoverageCategory = (typeof COVERAGE_CATEGORIES)[number];

type Rule = [
  CoverageCategory | ((match: RegExpExecArray) => CoverageCategory),
  RegExp,
];

const RULES: Rule[] = [
  // 이름에 질병·상해·후유장해가 같이 들어 있어 맨 먼저 거른다.
  ["납입면제", /납입면제/],
  // "(실손)" 꼬리표가 붙은 배상·벌금은 실손의료비가 아니다 — 이름이 실손으로 시작하거나 실손의료가 있을 때만.
  ["실손의료비", /^실손|실손의료/],
  // 운전자 비용 담보는 이름에 "타인사망" 같은 말이 들어가므로 사망보다 먼저 본다.
  // (교통상해 후유장해·사망은 아래 낱말에 안 걸려 사망·후유장해로 간다.)
  ["운전자", /자동차|교통사고|벌금|변호사선임|운전자/],
  ["사망", /사망/],
  ["후유장해", /후유장해/],
  ["암 진단", /암.{0,12}진단|진단.{0,6}암/],
  ["암 수술", /암.{0,8}수술/],
  ["암 입원", /암.{0,10}입원/],
  ["항암 치료", /항암|방사선|약물치료/],
  ["암 생활비", /생활비.{0,6}암|암.{0,6}생활비/],
  ["암 기타", /암/],
  ["뇌혈관", /뇌졸중|뇌출혈|뇌경색|뇌혈관/],
  ["심장", /심근경색|허혈성|심장|협심증|심혈관/],
  ["배상·재물", /배상책임|화재|붕괴|법률비용|반려동물|재물/],
  // 양성종양 종수술비는 체계가 다른 별도 보장이라 일반 종수술비보다 먼저 가른다.
  [
    (m) => `양성종양 수술 ${m[1]}종` as CoverageCategory,
    /양성종양.*수술.*\(([1-4])종\)/,
  ],
  // 종수술비: "(3종)" 이나 "[3종수술자금]" 처럼 종이 하나로 적힌 것만 그 종으로 본다.
  // "1~4종 수술비(시술포함)" 처럼 구간만 적힌 것, "특약1종" 같은 상품 구분은 해당하지 않는다.
  [
    (m) => `수술 ${m[1] ?? m[2]}종` as CoverageCategory,
    /수술.*\(([1-5])종\)|\[([1-5])종수술자금\]/,
  ],
  // "입원 수술비" 는 수술이다 — 수술을 입원보다 먼저.
  ["수술", /수술|봉합술|차단술/],
  ["입원", /입원/],
  ["진단", /진단/],
  ["치료·통원", /치료비|치료|응급실|통원/],
];

const CLASS_CATEGORY = new Set<string>(COVERAGE_CATEGORIES);

/**
 * 종별 세부 금액 칸을 미리 만들어 준다(금액은 0 — 설계사가 채운다).
 * 이름에 "1~4종" 처럼 구간이 있으면 그 구간만큼, 없으면 1~5종.
 * 분야는 기본값일 뿐이고 줄마다 바꿀 수 있다(6종 이상은 종별 분야가 없어 일반 "수술").
 */
export function classDetailPreset(name: string) {
  const range = /([1-8])\s*~\s*([1-8])종/.exec(name);
  const [from, to] = range ? [Number(range[1]), Number(range[2])] : [1, 5];
  const benign = name.includes("양성종양");
  const rows = [];
  for (let n = from; n <= to; n++) {
    const wanted = `${benign ? "양성종양 수술" : "수술"} ${n}종`;
    rows.push({
      label: `${n}종`,
      amount: 0,
      category: (CLASS_CATEGORY.has(wanted)
        ? wanted
        : "수술") as CoverageCategory,
    });
  }
  return rows;
}

export function categorize(name: string): CoverageCategory {
  for (const [category, pattern] of RULES) {
    const match = pattern.exec(name);
    if (match)
      return typeof category === "function" ? category(match) : category;
  }
  return "주계약·기타";
}
