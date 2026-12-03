import { z } from "zod";

// 가입 가능 상품 자료팩(uw-pack/1) — 판매자가 매월 보험사 자료를 정리해 올리고, 구독자 앱이 받아 쓴다.
export const UW_PACK_SCHEMA = "uw-pack/1";

const productSchema = z.object({
  insurer: z.string().trim().min(1),
  name: z.string().trim().min(1),
  /** 종류(예: 종합건강, 암, 운전자) */
  family: z.string().trim().default(""),
  /** 갱신형·비갱신형 */
  renewal: z.string().trim().default(""),
  /** 심사형: "일반" · "간편 3.5.5" · "건강고지 5년" */
  uw: z.string().trim().min(1),
  /** 심사형 기본 질문에 더할 질문(질문 표기법). 예: "5년:질병=고혈압" */
  questions: z.string().trim().default(""),
  /** 허용 병명(유병자 고지형): 이 병 기록만 있는 진료는 이 상품 판정에서 뺀다. 쉼표로 구분. */
  allow: z.string().trim().default(""),
  ageMin: z.number().int().min(0).optional(),
  ageMax: z.number().int().min(0).optional(),
  /** "" = 남녀 모두, "M" | "F" */
  gender: z.enum(["", "M", "F"]).default(""),
  /** 보장: "일반암 진단비=3000"(만원) · "질병수술비=30만원" · "사망=50,000,000원" · 금액 없이 이름만도 가능 */
  coverages: z.array(z.string().trim().min(1)).default([]),
  price: z
    .object({
      monthly: z.number().int().min(0),
      basis: z.string().trim().default(""),
    })
    .optional(),
  /** YYYY-MM */
  saleMonth: z.string().trim().default(""),
  note: z.string().trim().default(""),
  /** 주면 이 값이 숨기기·고정 열쇠가 된다. */
  id: z.string().trim().default(""),
});

export const uwPackSchema = z.object({
  schema: z.literal(UW_PACK_SCHEMA),
  /** 기준월 YYYY-MM */
  month: z.string().regex(/^\d{4}-\d{2}$/),
  title: z.string().trim().default(""),
  source: z.string().trim().default(""),
  /** 예시 자료면 true — 화면에 "예시"라고 알린다. */
  sample: z.boolean().default(false),
  /** 질병 묶음 이름 → KCD 범위들(예: ["K50-K51", "I10"]). 같은 이름이면 기본 묶음보다 우선. */
  diseaseSets: z.record(z.string(), z.array(z.string())).default({}),
  products: z.array(productSchema),
});

export type UwPack = z.infer<typeof uwPackSchema>;
export type UwProduct = UwPack["products"][number];

/** 숨기기·고정 열쇠. 판매월 표시 "(26.09)" 를 빼서 다음 달 자료팩에서도 같은 상품으로 이어진다. */
export function productKey(
  p: Pick<UwProduct, "id" | "insurer" | "name" | "uw">,
) {
  if (p.id) return p.id;
  const name = p.name
    .replace(/\(\s*\d{2,4}\.\d{1,2}(\.\d{1,2})?\s*\)/g, "")
    .trim();
  return `${p.insurer}|${name}|${p.uw}`;
}

/** 기준월에서 몇 달 지났는지(오늘이 같은 달이면 0). */
export function monthsStale(packMonth: string, today: string) {
  const [py, pm] = packMonth.split("-").map(Number) as [number, number];
  const [ty, tm] = today.split("-").map(Number) as [number, number];
  return Math.max(0, (ty - py) * 12 + (tm - pm));
}

/** "일반암 진단비=3000" → { name, amount(원) }. 단위 없으면 만원. 금액이 없으면 0. */
export function parseCoverage(text: string): { name: string; amount: number } {
  const i = text.lastIndexOf("=");
  if (i < 0) return { name: text.trim(), amount: 0 };
  const name = text.slice(0, i).trim();
  const raw = text.slice(i + 1).replace(/[,\s]/g, "");
  const m = /^(\d+(?:\.\d+)?)(억원|억|만원|만|원)?$/.exec(raw);
  if (!m) return { name: text.trim(), amount: 0 };
  const unit = {
    억원: 100_000_000,
    억: 100_000_000,
    만원: 10_000,
    만: 10_000,
    원: 1,
  }[m[2] ?? "만"]!;
  return { name, amount: Math.round(Number(m[1]) * unit) };
}
