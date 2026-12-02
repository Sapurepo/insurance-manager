// 고객 장부 — 설계사 본인 구글 드라이브의 `보험관리툴/data.json` 한 파일. 판매자 서버로 가지 않는다(BYOD).
export const BOOK_SCHEMA = "insurance-book/1";

interface Rec {
  id: string;
  /** 병합 기준. 같은 레코드는 더 늦게 고친 쪽이 이긴다. */
  updatedAt: string;
}

export interface Customer extends Rec {
  name: string;
  phone?: string;
  birthDate?: string;
  note?: string;
}

export interface Contract extends Rec {
  customerId: string;
  insurer: string;
  productName: string;
  status: "유지" | "가입 예정" | "해지";
  monthlyPremium: number;
  startDate?: string;
  coverages: { name: string; amount: number }[];
}

export interface Memo extends Rec {
  customerId: string;
  body: string;
}

export interface Book {
  schema: typeof BOOK_SCHEMA;
  customers: Record<string, Customer>;
  contracts: Record<string, Contract>;
  memos: Record<string, Memo>;
  /** 지운 레코드 id → 지운 시각. 다른 기기의 옛 사본이 되살리지 못하게 남긴다. */
  tombstones: Record<string, string>;
}

export const COLLECTIONS = ["customers", "contracts", "memos"] as const;
export type Collection = (typeof COLLECTIONS)[number];

export const emptyBook = (): Book => ({
  schema: BOOK_SCHEMA,
  customers: {},
  contracts: {},
  memos: {},
  tombstones: {},
});

export class CorruptBookError extends Error {
  constructor(reason: string) {
    super(
      `드라이브의 장부 파일을 읽지 못했어요(${reason}). 덮어쓰지 않았어요.`,
    );
  }
}

const isMap = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

/** 깨진 파일을 빈 장부로 취급하면 다음 저장이 전부 지운다 — 그래서 던진다. */
export function parseBook(text: string): Book {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new CorruptBookError("JSON 형식 오류");
  }
  if (!isMap(raw) || raw.schema !== BOOK_SCHEMA) {
    throw new CorruptBookError("알 수 없는 형식");
  }
  for (const key of [...COLLECTIONS, "tombstones"] as const) {
    if (!isMap(raw[key])) throw new CorruptBookError(`${key} 없음`);
  }
  return raw as unknown as Book;
}

export const liveCount = (book: Book) =>
  COLLECTIONS.reduce((n, c) => n + Object.keys(book[c]).length, 0);
