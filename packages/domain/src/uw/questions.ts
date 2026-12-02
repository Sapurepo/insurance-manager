// 청약서 질문 표기법 — "기간:종류[=질병]" 을 | 로 잇는다.
//   3개월:진찰소견 | 5년:입원수술 | 5년:질병=6대,고혈압 | 5년:7일치료 | 5년:30일투약 | 1년:투약 | 3개월:진료 | 1년:수술 | 5년:입원

export const QUESTION_KINDS = [
  "진찰소견",
  "진료",
  "투약",
  "입원",
  "수술",
  "입원수술",
  "질병",
  "7일치료",
  "30일투약",
] as const;

export type QuestionKind = (typeof QUESTION_KINDS)[number];

export interface UwQuestion {
  /** 기간(개월) */
  months: number;
  kind: QuestionKind;
  /** kind 가 질병일 때: 질병 묶음 이름이나 병명들 */
  diseases: string[];
  /** 화면에 보일 글: "5년 이내 입원·수술" */
  label: string;
}

export class QuestionSyntaxError extends Error {
  constructor(text: string, reason: string) {
    super(`질문 "${text}" 을 읽지 못했어요: ${reason}`);
  }
}

const KIND_LABEL: Record<QuestionKind, string> = {
  진찰소견: "진찰·검사 소견(재검·추가검사)",
  진료: "진찰·검사·치료",
  투약: "투약",
  입원: "입원",
  수술: "수술",
  입원수술: "입원·수술",
  질병: "질병 진단·치료",
  "7일치료": "계속하여 7일 이상 치료",
  "30일투약": "계속하여 30일 이상 투약",
};

const periodLabel = (months: number) =>
  months % 12 === 0 ? `${months / 12}년` : `${months}개월`;

function parsePeriod(text: string, whole: string): number {
  const m = /^(\d+)\s*(개월|년)$/.exec(text.trim());
  if (!m)
    throw new QuestionSyntaxError(whole, "기간은 '3개월'·'5년' 처럼 적어요");
  const n = Number(m[1]);
  if (n <= 0) throw new QuestionSyntaxError(whole, "기간이 0 이에요");
  return m[2] === "년" ? n * 12 : n;
}

export function parseQuestions(dsl: string): UwQuestion[] {
  return dsl
    .split("|")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const colon = part.indexOf(":");
      if (colon < 0)
        throw new QuestionSyntaxError(part, "'기간:종류' 꼴이어야 해요");
      const months = parsePeriod(part.slice(0, colon), part);
      const [kindText = "", diseaseText = ""] = part
        .slice(colon + 1)
        .split("=");
      const kind = kindText.trim() as QuestionKind;
      if (!QUESTION_KINDS.includes(kind)) {
        throw new QuestionSyntaxError(
          part,
          `종류는 ${QUESTION_KINDS.join("·")} 중 하나예요`,
        );
      }
      const diseases = diseaseText
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean);
      if (kind === "질병" && diseases.length === 0) {
        throw new QuestionSyntaxError(
          part,
          "질병은 '질병=6대,고혈압' 처럼 병을 적어요",
        );
      }
      if (kind !== "질병" && diseases.length > 0) {
        throw new QuestionSyntaxError(part, "'=' 뒤 병명은 질병 질문에만 써요");
      }
      const what =
        kind === "질병" ? `${diseases.join("·")} 진단·치료` : KIND_LABEL[kind];
      return {
        months,
        kind,
        diseases,
        label: `${periodLabel(months)} 이내 ${what}`,
      };
    });
}

/**
 * 심사형 이름 → 기본 질문.
 *  - "간편 A.N.C": A개월 진찰소견 · N년 입원·수술(0이면 없음) · C년 6대 질병
 *  - "일반": 일반고지 7문항
 *  - "건강고지 N년": 일반 7문항 + N년 입원·수술
 * 상품별 청약서 원문과 대조하기 전의 가정이다 — 화면은 항상 "청약서 질문 원문이 최종"이라고 알린다.
 */
const GENERAL =
  "3개월:진료 | 1년:진찰소견 | 5년:입원 | 5년:수술 | 5년:7일치료 | 5년:30일투약 | 5년:질병=10대";

export function templateQuestions(uw: string): string {
  const text = uw.trim();
  const simple = /^간편\s*(\d+)[.·\-\s](\d+)[.·\-\s](\d+)$/.exec(text);
  if (simple) {
    const [, a, n, c] = simple;
    return [
      `${a}개월:진찰소견`,
      Number(n) > 0 ? `${n}년:입원수술` : "",
      `${c}년:질병=6대`,
    ]
      .filter(Boolean)
      .join(" | ");
  }
  if (text === "일반") return GENERAL;
  const health = /^건강고지\s*(\d+)년$/.exec(text);
  if (health) return `${GENERAL} | ${health[1]}년:입원수술`;
  throw new QuestionSyntaxError(
    uw,
    "심사형은 '일반'·'간편 3.5.5'·'건강고지 5년' 꼴이어야 해요",
  );
}

/** 상품의 질문 전체 = 심사형 기본 질문 + 상품에 따로 적은 질문. */
export function productQuestions(p: {
  uw: string;
  questions: string;
}): UwQuestion[] {
  return parseQuestions(
    [templateQuestions(p.uw), p.questions].filter(Boolean).join(" | "),
  );
}
