import { insuranceAge } from "../dates";
import { engine, type HiraRecord, normalizeKcd } from "../disclosure";
import { productKey, type UwPack, type UwProduct } from "./pack";
import { productQuestions, type UwQuestion } from "./questions";

// 가입 가능 상품 매칭 — 자료팩의 상품마다 청약서 질문을 심평원 기록에 대 본다.
// 결과는 참고용 예상이다. 청약서 질문 원문과 보험사 전산 심사가 최종이다.

/**
 * 질병 묶음(초안 — 상품별 청약서 정의와 대조 전). 값은 KCD 범위나 다른 묶음 이름.
 * 자료팩의 diseaseSets 에 같은 이름이 있으면 그쪽이 우선한다.
 */
export const DISEASE_SETS: Record<string, string[]> = {
  암: ["C00-C97"],
  유사암: ["C44", "C73", "D00-D09", "D37-D48"],
  백혈병: ["C90-C95"],
  뇌졸중: ["I60-I63", "I65-I66"],
  뇌출혈: ["I60-I62"],
  뇌경색: ["I63"],
  뇌혈관질환: ["I60-I69"],
  심근경색: ["I21-I23"],
  협심증: ["I20"],
  허혈성심장질환: ["I20-I25"],
  심장판막증: ["I05-I09", "I34-I37"],
  간경화: ["K70.3", "K74.3-K74.6"],
  고혈압: ["I10-I15"],
  당뇨병: ["E10-E14"],
  에이즈: ["B20-B24", "Z21"],
  "6대": ["암", "뇌졸중", "심근경색", "협심증", "심장판막증", "간경화"],
  "10대": ["6대", "백혈병", "고혈압", "당뇨병", "에이즈"],
};

type Sets = Record<string, string[]>;

/** 묶음 이름을 풀어 KCD 범위 목록으로. 묶음에 없는 이름은 병명 글자로 남긴다. */
function resolve(
  names: string[],
  sets: Sets,
  seen = new Set<string>(),
): { ranges: string[]; words: string[] } {
  const ranges: string[] = [];
  const words: string[] = [];
  for (const name of names) {
    if (seen.has(name)) continue;
    const entry = sets[name];
    if (entry) {
      seen.add(name);
      const inner = resolve(entry, sets, seen);
      ranges.push(...inner.ranges);
      words.push(...inner.words);
    } else if (/^[A-Za-z]\d{2}/.test(name)) ranges.push(name);
    else words.push(name);
  }
  return { ranges, words };
}

/** "K74.3-K74.6" · "I10" · "C00-C97" 안에 코드가 드는지. 세분류 없는 코드는 해당 쪽으로 본다. */
function inRange(code: string, range: string) {
  const c = normalizeKcd(code);
  const [fromText, toText = fromText] = range.split("-");
  const from = normalizeKcd(fromText ?? "");
  const to = normalizeKcd(toText ?? "");
  if (!c || !from || !to || c.base < from.base || c.base > to.base)
    return false;
  if (!c.sub) return true;
  const low = from.sub ? from.key : `${from.base}.00`;
  const high = to.sub
    ? `${to.base}.${`${to.sub}99`.slice(0, 2)}`
    : `${to.base}.ZZ`;
  return c.key >= low && c.key <= high;
}

function matchesDisease(
  record: HiraRecord,
  target: { ranges: string[]; words: string[] },
) {
  if (record.kcd.some((code) => target.ranges.some((r) => inRange(code, r))))
    return true;
  return record.diseases.some((d) => target.words.some((w) => d.includes(w)));
}

export type Answer = "O" | "?" | "X";

export interface QuestionResult {
  question: UwQuestion;
  /** O 해당 · ? 확인 필요 · X 조회자료에서 못 찾음 */
  answer: Answer;
  /** 설계사에게 보일 설명 */
  note: string;
  /** 근거가 된 자료 줄 번호 */
  rows: number[];
}

const MEDICAL_LOOKBACK = 60;
const MEDICATION_LOOKBACK = 12;

/** 조회 범위를 넘는 질문에 붙이는 말 — 0건을 "없음"으로 확정하지 않는다. */
function beyond(question: UwQuestion) {
  const limit =
    question.kind === "투약" || question.kind === "30일투약"
      ? MEDICATION_LOOKBACK
      : MEDICAL_LOOKBACK;
  if (question.months <= limit) return "";
  return ` ${limit / 12}년 넘는 기간은 심평원 자료에 없어요 — 본인 확인이 필요해요.`;
}

export function evalQuestion(
  question: UwQuestion,
  records: readonly HiraRecord[],
  asOfDate: string,
  sets: Sets = DISEASE_SETS,
): QuestionResult {
  const inWindow = engine.recordsInWindow(records, asOfDate, question.months);
  const rowsOf = (list: readonly HiraRecord[]) => [
    ...new Set(list.map((r) => r.row)),
  ];
  const done = (
    answer: Answer,
    note: string,
    hits: readonly HiraRecord[] = [],
  ): QuestionResult => ({
    question,
    answer,
    note: `${note}${beyond(question)}`.trim(),
    rows: rowsOf(hits),
  });
  const exists = (
    hits: HiraRecord[],
    found: string,
    none = "조회자료에서는 찾지 못했어요.",
  ) => (hits.length ? done("O", found, hits) : done("X", none));

  switch (question.kind) {
    case "진찰소견": {
      const strong = inWindow.filter(
        (r) =>
          engine.isRecheck(r) || engine.isInpatient(r) || engine.isSurgery(r),
      );
      if (strong.length)
        return done(
          "O",
          "재검·추가검사 소견이나 입원·수술 기록이 있어요.",
          strong,
        );
      const visits = inWindow.filter((r) => !engine.isMedication(r));
      return visits.length
        ? done(
            "?",
            "진찰 기록이 있어요. 추가검사·치료 소견을 받았는지는 기록에 없어서 본인 확인이 필요해요.",
            visits,
          )
        : done("X", "조회자료에서는 찾지 못했어요.");
    }
    case "진료":
      return exists(inWindow, "진찰·검사·투약 기록이 있어요.");
    case "투약":
      return exists(
        inWindow.filter(engine.isMedication),
        "투약 기록이 있어요.",
      );
    case "입원":
      return exists(inWindow.filter(engine.isInpatient), "입원 기록이 있어요.");
    case "수술":
      return exists(
        inWindow.filter(engine.isSurgery),
        "수술 기록이 있어요.",
        "조회자료에서는 찾지 못했어요. 입원 없이 받은 수술은 자료에 안 나올 수 있어 본인 확인이 필요해요.",
      );
    case "입원수술":
      return exists(
        inWindow.filter((r) => engine.isInpatient(r) || engine.isSurgery(r)),
        "입원 또는 수술 기록이 있어요.",
        "조회자료에서는 찾지 못했어요. 입원 없이 받은 수술은 자료에 안 나올 수 있어 본인 확인이 필요해요.",
      );
    case "질병": {
      const target = resolve(question.diseases, sets);
      return exists(
        inWindow.filter((r) => matchesDisease(r, target)),
        "해당 질병 코드의 기록이 있어요. 확정 진단인지 확인해 주세요.",
      );
    }
    case "7일치료": {
      const episodes = engine.treatmentEpisodes(records, {
        asOfDate,
        months: question.months,
      });
      return episodes.length
        ? done(
            "?",
            "같은 병으로 이어진 진료가 7일 이상으로 계산돼요. 실제로 계속 치료받았는지 본인 확인이 필요해요.",
            episodes.flatMap((e) => e.records),
          )
        : done("X", "조회자료에서는 찾지 못했어요.");
    }
    case "30일투약": {
      const f = engine.medication30dFindings(records, {
        asOfDate,
        months: question.months,
      });
      const all = [
        ...f.single,
        ...f.accumulated,
        ...f.sameDisease,
        ...f.pharmacyVisits,
      ];
      return all.length
        ? done(
            "?",
            "투약이 30일 이상으로 계산되거나 같은 병으로 조제가 여러 번 있어요. 실제로 계속 복용했는지 본인 확인이 필요해요.",
            all.flatMap((x) => x.records),
          )
        : done("X", "조회자료에서는 찾지 못했어요.");
    }
  }
}

export type Verdict = "eligible" | "review" | "disclose" | "excluded";

export const VERDICT_LABEL: Record<Verdict, string> = {
  eligible: "가입 가능(예상)",
  review: "확인 필요",
  disclose: "고지 해당",
  excluded: "나이·성별 밖",
};

export interface ProductMatch {
  key: string;
  product: UwProduct;
  verdict: Verdict;
  /** 나이·성별로 빠진 이유. 그때는 질문을 보지 않는다. */
  excludedReason?: string;
  questions: QuestionResult[];
}

export interface MatchOptions {
  asOfDate: string;
  /** 주면 보험나이·성별로 가입 대상인지 본다. 값은 계산에만 쓰고 결과에 담지 않는다. */
  birthDate?: string;
  gender?: "M" | "F";
}

/** 허용 병명(유병자 고지형): 그 병 코드만 있는 기록은 이 상품 판정에서 뺀다. */
function withoutAllowed(
  records: readonly HiraRecord[],
  allow: string,
  sets: Sets,
) {
  const names = allow
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!names.length) return records;
  const target = resolve(names, sets);
  return records.filter((r) => {
    if (r.kcd.length)
      return !r.kcd.every((code) =>
        target.ranges.some((range) => inRange(code, range)),
      );
    if (r.diseases.length)
      return !r.diseases.every((d) => target.words.some((w) => d.includes(w)));
    return true;
  });
}

export function matchProduct(
  product: UwProduct,
  records: readonly HiraRecord[],
  options: MatchOptions,
  packSets: Sets = {},
): ProductMatch {
  const key = productKey(product);
  const base = { key, product, questions: [] as QuestionResult[] };

  if (options.gender && product.gender && product.gender !== options.gender) {
    return {
      ...base,
      verdict: "excluded",
      excludedReason: `${product.gender === "M" ? "남성" : "여성"}만 가입할 수 있어요.`,
    };
  }
  if (
    options.birthDate &&
    (product.ageMin !== undefined || product.ageMax !== undefined)
  ) {
    const age = insuranceAge(options.birthDate, options.asOfDate);
    if (
      (product.ageMin !== undefined && age < product.ageMin) ||
      (product.ageMax !== undefined && age > product.ageMax)
    ) {
      return {
        ...base,
        verdict: "excluded",
        excludedReason: `보험나이 ${age}세 — 가입 나이(${product.ageMin ?? 0}~${product.ageMax ?? "제한 없음"}세) 밖이에요.`,
      };
    }
  }

  const sets = { ...DISEASE_SETS, ...packSets };
  const usable = withoutAllowed(records, product.allow, sets);
  const questions = productQuestions(product).map((q) =>
    evalQuestion(q, usable, options.asOfDate, sets),
  );
  const verdict: Verdict = questions.some((q) => q.answer === "O")
    ? "disclose"
    : questions.some((q) => q.answer === "?")
      ? "review"
      : "eligible";
  return { key, product, verdict, questions };
}

const ORDER: Record<Verdict, number> = {
  eligible: 0,
  review: 1,
  disclose: 2,
  excluded: 3,
};

/** 자료팩의 상품 전체를 한 번에 판정한다. 가입 가능 → 확인 필요 → 고지 해당 → 나이·성별 밖 순. */
export function matchProducts(
  pack: UwPack,
  records: readonly HiraRecord[],
  options: MatchOptions,
): ProductMatch[] {
  return pack.products
    .map((p) => matchProduct(p, records, options, pack.diseaseSets))
    .sort(
      (a, b) =>
        ORDER[a.verdict] - ORDER[b.verdict] ||
        a.product.insurer.localeCompare(b.product.insurer, "ko"),
    );
}
