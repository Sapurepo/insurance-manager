import { type UwPack, type UwProduct, productKey, uwPackSchema } from "./pack";
import { productQuestions } from "./questions";

// 보험사별 상품표(CSV 등) → 자료팩. 오류가 하나라도 있으면 자료팩을 만들지 않는다.

export const PACK_COLUMNS = [
  "보험사",
  "상품명",
  "종류",
  "갱신",
  "심사형",
  "질문",
  "허용병명",
  "최소나이",
  "최대나이",
  "성별",
  "보장",
  "월보험료",
  "보험료기준",
  "판매월",
  "비고",
  "id",
] as const;

type Column = (typeof PACK_COLUMNS)[number];

export interface PackSource {
  /** 파일 이름(오류 안내용) */
  name: string;
  /** 머리글 줄을 포함한 칸 배열 */
  rows: unknown[][];
}

export interface BuildError {
  file: string;
  /** 파일 안의 행 번호(1부터). 파일 전체 문제면 0. */
  row: number;
  message: string;
}

export interface BuildResult {
  pack: UwPack | null;
  errors: BuildError[];
  /** 파일별로 읽은 상품 수 */
  counts: { file: string; products: number }[];
}

const text = (v: unknown) => (v == null ? "" : String(v).trim());
const numberOrUndefined = (v: unknown) => {
  const s = text(v).replace(/[,\s원세]/g, "");
  return s === "" ? undefined : Number(s);
};
const GENDER: Record<string, "M" | "F" | ""> = {
  "": "",
  남: "M",
  남자: "M",
  M: "M",
  여: "F",
  여자: "F",
  F: "F",
  공통: "",
  남녀: "",
};

export function buildPack(
  meta: { month: string; title?: string; source?: string; sample?: boolean },
  sources: PackSource[],
): BuildResult {
  const errors: BuildError[] = [];
  const counts: BuildResult["counts"] = [];
  const products: UwProduct[] = [];
  const seen = new Map<string, string>();

  for (const source of sources) {
    const headerIndex = source.rows.slice(0, 10).findIndex((r) => {
      const cols = r.map(text);
      return (
        cols.includes("보험사") &&
        cols.includes("상품명") &&
        cols.includes("심사형")
      );
    });
    if (headerIndex < 0) {
      errors.push({
        file: source.name,
        row: 0,
        message: "머리글(보험사·상품명·심사형)을 찾지 못했어요.",
      });
      continue;
    }
    const columnAt = source.rows[headerIndex]!.map(text);
    let count = 0;

    source.rows.slice(headerIndex + 1).forEach((cells, offset) => {
      if (cells.every((c) => text(c) === "")) return;
      const row = headerIndex + offset + 2;
      const get = (col: Column) => {
        const i = columnAt.indexOf(col);
        return i < 0 ? undefined : cells[i];
      };
      const fail = (message: string) =>
        void errors.push({ file: source.name, row, message });

      const genderText = text(get("성별"));
      if (!(genderText in GENDER))
        return fail(`성별 "${genderText}" 은 남·여·공통 중 하나여야 해요.`);
      const monthly = numberOrUndefined(get("월보험료"));
      const parsed = uwPackSchema.shape.products.element.safeParse({
        insurer: text(get("보험사")),
        name: text(get("상품명")),
        family: text(get("종류")),
        renewal: text(get("갱신")),
        uw: text(get("심사형")),
        questions: text(get("질문")),
        allow: text(get("허용병명")),
        ageMin: numberOrUndefined(get("최소나이")),
        ageMax: numberOrUndefined(get("최대나이")),
        gender: GENDER[genderText],
        coverages: text(get("보장"))
          .split(";")
          .map((c) => c.trim())
          .filter(Boolean),
        price:
          monthly === undefined
            ? undefined
            : { monthly, basis: text(get("보험료기준")) },
        saleMonth: text(get("판매월")),
        note: text(get("비고")),
        id: text(get("id")),
      });
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        return fail(
          `${issue?.path.join(".") ?? ""} 칸을 확인해 주세요 — 보험사·상품명·심사형은 꼭 있어야 하고 나이·보험료는 숫자여야 해요.`,
        );
      }
      try {
        productQuestions(parsed.data);
      } catch (e) {
        return fail(e instanceof Error ? e.message : "질문을 읽지 못했어요.");
      }
      const key = productKey(parsed.data);
      const first = seen.get(key);
      if (first)
        return fail(
          `같은 상품(보험사·상품명·심사형)이 이미 있어요 — ${first}.`,
        );
      seen.set(key, `${source.name} ${row}행`);
      products.push(parsed.data);
      count += 1;
    });
    counts.push({ file: source.name, products: count });
  }

  if (!errors.length && products.length === 0) {
    errors.push({ file: "", row: 0, message: "상품이 한 줄도 없어요." });
  }
  if (errors.length) return { pack: null, errors, counts };

  const pack = uwPackSchema.safeParse({
    schema: "uw-pack/1",
    ...meta,
    products,
  });
  if (!pack.success) {
    return {
      pack: null,
      errors: [
        { file: "", row: 0, message: "기준월은 2026-12 처럼 적어 주세요." },
      ],
      counts,
    };
  }
  return { pack: pack.data, errors: [], counts };
}

/** 빈 상품표 양식(CSV, 엑셀용 BOM). 둘째 줄은 적는 방법 예시. */
export function packTemplateCsv() {
  const example = [
    "가상손해보험",
    "가상 간편건강보험(26.12)",
    "종합건강",
    "비갱신형",
    "간편 3.5.5",
    "5년:질병=고혈압",
    "당뇨병",
    "30",
    "80",
    "공통",
    "일반암 진단비=3000;질병수술비=30",
    "98000",
    "50세 남 20년납",
    "2026-12",
    "",
    "",
  ];
  return `﻿${PACK_COLUMNS.join(",")}\r\n${example.map((c) => (c.includes(",") ? `"${c}"` : c)).join(",")}\r\n`;
}
