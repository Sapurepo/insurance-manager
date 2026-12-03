import type {
  Book,
  Contract,
  ContractStatus,
  Coverage,
  Customer,
} from "./book";

// 엑셀 등으로 정리한 자료 → 장부. 담보 한 줄에 한 행, 고객·계약 정보는 행마다 반복한다.
// 파일은 이 기기에서만 읽는다(서버로 보내지 않음).

export const SHEET_COLUMNS = [
  "고객명",
  "생년월일",
  "성별",
  "연락처",
  "보험사",
  "상품명",
  "상태",
  "월보험료",
  "계약일",
  "만기일",
  "담보명",
  "가입금액",
  "담보만기",
  "증권번호",
  "계약자",
  "피보험자",
  "수익자",
  "납입기간",
  "납입주기",
] as const;

type Column = (typeof SHEET_COLUMNS)[number];

/** 비슷한 머리글도 알아본다(공백·괄호 안 글자는 빼고 비교). */
const ALIASES: Record<Column, string[]> = {
  고객명: ["고객명", "이름", "성명", "고객"],
  생년월일: ["생년월일", "생일", "출생일"],
  성별: ["성별"],
  연락처: ["연락처", "전화", "전화번호", "휴대폰", "핸드폰"],
  보험사: ["보험사", "보험회사", "회사", "회사명"],
  상품명: ["상품명", "상품", "보험명", "보험상품"],
  상태: ["상태", "계약상태", "유지여부"],
  월보험료: ["월보험료", "월납보험료", "보험료", "월납"],
  계약일: ["계약일", "가입일", "계약일자", "가입일자", "청약일"],
  만기일: ["만기일", "만기", "보험만기", "만기일자"],
  담보명: ["담보명", "담보", "특약명", "특약", "보장명", "보장내용"],
  가입금액: ["가입금액", "보장금액", "금액"],
  담보만기: ["담보만기", "특약만기", "보장만기"],
  증권번호: ["증권번호", "계약번호", "증권no"],
  계약자: ["계약자", "계약자명"],
  피보험자: ["피보험자", "피보험자명"],
  수익자: ["수익자", "수익자명", "사망수익자"],
  납입기간: ["납입기간", "납기"],
  납입주기: ["납입주기", "납입방법", "납입형태"],
};

const normalizeHeader = (v: unknown) =>
  String(v ?? "")
    .replace(/\(.*?\)|\s/g, "")
    .trim();

const LOOKUP = new Map<string, Column>(
  Object.entries(ALIASES).flatMap(([col, names]) =>
    names.map((n) => [n, col as Column]),
  ),
);

export class SheetFormatError extends Error {
  constructor() {
    super(
      "머리글을 찾지 못했어요. 첫 줄에 고객명·보험사·상품명 같은 머리글이 있어야 해요. 양식을 내려받아 맞춰 주세요.",
    );
  }
}

const text = (v: unknown) => (v == null ? "" : String(v).trim());

const pad = (n: number) => String(n).padStart(2, "0");

/** 날짜 칸: 엑셀 날짜·"2024-11-20"·"2024.11.20"·"20241120"·엑셀 일련번호. 못 읽으면 undefined. */
export function sheetDate(v: unknown): string | undefined {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  }
  if (typeof v === "number" && v > 10_000 && v < 80_000) {
    // 엑셀 일련번호(1899-12-30 기준 일수)
    return sheetDate(new Date(Date.UTC(1899, 11, 30) + v * 86_400_000));
  }
  const s = text(v);
  const m = /^(\d{4})[-./]?\s*(\d{1,2})[-./]?\s*(\d{1,2})\.?$/.exec(s);
  if (!m) return undefined;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y >= 9999) return undefined;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/** 금액 칸(원): 숫자·"50,000원"·"3000만원"·"1억 5000만". 단위가 없으면 원. */
export function sheetMoney(v: unknown): number {
  if (typeof v === "number") return Math.round(v);
  const s = text(v).replace(/[,\s원]/g, "");
  if (!s) return 0;
  const m =
    /^(?:(\d+(?:\.\d+)?)억)?(?:(\d+(?:\.\d+)?)만)?(\d+(?:\.\d+)?)?$/.exec(s);
  if (!m) return 0;
  return Math.round(
    Number(m[1] ?? 0) * 100_000_000 +
      Number(m[2] ?? 0) * 10_000 +
      Number(m[3] ?? 0),
  );
}

const STATUS: Record<string, ContractStatus> = {
  유지: "유지",
  정상: "유지",
  "가입 예정": "가입 예정",
  가입예정: "가입 예정",
  예정: "가입 예정",
  제안: "가입 예정",
  만기: "만기",
  해지: "해지",
  소멸: "해지",
  실효: "해지",
};

const GENDER: Record<string, Customer["gender"]> = {
  남: "M",
  남자: "M",
  M: "M",
  m: "M",
  여: "F",
  여자: "F",
  F: "F",
  f: "F",
};

export interface SheetSummary {
  customers: number;
  contracts: number;
  coverages: number;
  /** 건너뛴 행(엑셀의 행 번호)과 이유 */
  skipped: { row: number; reason: string }[];
}

/**
 * 칸 배열(첫 머리글 줄 포함)을 장부에 합친다.
 * - 같은 고객 = 이름+생년월일, 같은 계약 = 그 고객의 보험사+상품명+계약일 → 덮어쓰고 중복을 만들지 않는다.
 * - 앱에서 적은 연락 기록·리모델링 표시, 직접 고친 담보(edited)·지운 담보(removedCoverages)는 지킨다.
 * - 한 번에 올린 자료 안의 같은 계약은 그 자료의 담보들로 바꾼다(직접 고친 담보 제외).
 */
export function importSheet(
  book: Book,
  rows: unknown[][],
  now: string,
  makeId: () => string,
): { book: Book; summary: SheetSummary } {
  const headerIndex = rows.slice(0, 10).findIndex((r) => {
    const cols = new Set(r.map((c) => LOOKUP.get(normalizeHeader(c))));
    return (
      cols.has("고객명") &&
      (cols.has("보험사") || cols.has("상품명") || cols.has("생년월일"))
    );
  });
  if (headerIndex < 0) throw new SheetFormatError();
  const columnAt = rows[headerIndex]!.map((c) =>
    LOOKUP.get(normalizeHeader(c)),
  );

  const customers = { ...book.customers };
  const contracts = { ...book.contracts };
  const summary: SheetSummary = {
    customers: 0,
    contracts: 0,
    coverages: 0,
    skipped: [],
  };
  const seenCustomers = new Set<string>();
  /** 이번 자료에서 처음 만난 계약 — 그때 기존 담보(직접 고친 것 제외)를 비운다. */
  const seenContracts = new Set<string>();

  rows.slice(headerIndex + 1).forEach((cells, offset) => {
    const rowNo = headerIndex + offset + 2;
    const get = (col: Column) => {
      const i = columnAt.indexOf(col);
      return i < 0 ? undefined : cells[i];
    };
    if (cells.every((c) => text(c) === "")) return;

    const name = text(get("고객명"));
    if (!name)
      return void summary.skipped.push({
        row: rowNo,
        reason: "고객명이 비어 있어요",
      });
    const birthDate = sheetDate(get("생년월일"));

    const existing = Object.values(customers).find(
      (c) => c.name === name && (c.birthDate ?? "") === (birthDate ?? ""),
    );
    const customerId = existing?.id ?? makeId();
    if (!seenCustomers.has(customerId)) {
      seenCustomers.add(customerId);
      summary.customers += 1;
      customers[customerId] = {
        ...existing,
        id: customerId,
        name,
        birthDate: birthDate ?? existing?.birthDate,
        gender: GENDER[text(get("성별"))] ?? existing?.gender,
        phone: text(get("연락처")) || existing?.phone,
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
    }

    const insurer = text(get("보험사"));
    const productName = text(get("상품명"));
    if (!insurer && !productName) return; // 고객만 있는 행
    if (!insurer || !productName) {
      return void summary.skipped.push({
        row: rowNo,
        reason: "보험사와 상품명이 둘 다 있어야 해요",
      });
    }
    const startDate = sheetDate(get("계약일"));
    const prev = Object.values(contracts).find(
      (k) =>
        k.customerId === customerId &&
        k.insurer === insurer &&
        k.productName === productName &&
        (k.startDate ?? "") === (startDate ?? ""),
    );
    const contractId = prev?.id ?? makeId();
    const statusText = text(get("상태"));
    if (!seenContracts.has(contractId)) {
      seenContracts.add(contractId);
      summary.contracts += 1;
      contracts[contractId] = {
        ...prev,
        id: contractId,
        customerId,
        insurer,
        productName,
        status: STATUS[statusText] ?? prev?.status ?? "유지",
        monthlyPremium:
          get("월보험료") === undefined
            ? (prev?.monthlyPremium ?? 0)
            : sheetMoney(get("월보험료")),
        startDate,
        maturityDate: sheetDate(get("만기일")) ?? prev?.maturityDate,
        // 칸이 비어 있으면 손으로 넣어 둔 값을 지우지 않는다.
        policyNumber: text(get("증권번호")) || prev?.policyNumber,
        holderName: text(get("계약자")) || prev?.holderName,
        insuredName: text(get("피보험자")) || prev?.insuredName,
        beneficiaryName: text(get("수익자")) || prev?.beneficiaryName,
        payPeriod: text(get("납입기간")) || prev?.payPeriod,
        payCycle: text(get("납입주기")) || prev?.payCycle,
        coverages: (prev?.coverages ?? []).filter((c) => c.edited),
        source: "sheet",
        updatedAt: now,
      } satisfies Contract;
    }

    const coverageName = text(get("담보명"));
    if (!coverageName) return;
    const contract = contracts[contractId]!;
    // 직접 고친 담보와 지운 담보는 자료 값으로 바꾸지 않는다.
    if (contract.coverages.some((c) => c.name === coverageName && c.edited))
      return;
    if (contract.removedCoverages?.includes(coverageName)) return;
    const coverage: Coverage = {
      name: coverageName,
      amount: sheetMoney(get("가입금액")),
      maturityDate: sheetDate(get("담보만기")),
      ...(contract.status === "유지" || contract.status === "가입 예정"
        ? {}
        : { ended: true }),
    };
    contracts[contractId] = {
      ...contract,
      coverages: [...contract.coverages, coverage],
    };
    summary.coverages += 1;
  });

  return { book: { ...book, customers, contracts }, summary };
}

/** 빈 양식(CSV). 엑셀이 한글을 깨지 않도록 BOM 을 붙인다. 둘째 줄은 적는 방법 예시. */
export function sheetTemplateCsv() {
  const example = [
    "홍길동",
    "1985-03-04",
    "남",
    "010-0000-0000",
    "가상손해보험",
    "가상 건강보험",
    "유지",
    "87000",
    "2024-11-20",
    "2044-11-20",
    "일반암 진단비",
    "30000000",
    "2044-11-20",
    "L000000000",
    "홍길동",
    "홍길동",
    "법정상속인",
    "20년납",
    "월납",
  ];
  return `﻿${SHEET_COLUMNS.join(",")}\r\n${example.join(",")}\r\n`;
}
