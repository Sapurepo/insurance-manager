import type { CoverageCategory } from "./coverageCategory";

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
  /** YYYY-MM-DD */
  birthDate?: string;
  gender?: "M" | "F";
  note?: string;
  createdAt: string;
  /** 마지막으로 연락한 날(YYYY-MM-DD). "30일 연락 없음" 신호의 기준. */
  lastContactAt?: string;
  /** 처리한 연락 신호 키 → 처리한 날. 같은 신호가 다시 뜨지 않게 한다. */
  handled?: Record<string, string>;
  /**
   * 병력 확인(고지의무 정리)을 한 기록 — 날짜·자료 기준월·상품 개수만 남긴다.
   * 병명·상병코드·진료 기록은 장부에 저장하지 않는다.
   */
  /**
   * 진료 기록(민감정보)을 보기 전에 "고객 동의를 받았다"고 확인한 시각들(G-12). 추가만 한다.
   * 설계사의 확인일 뿐, 고객 동의서 자체는 아니다.
   */
  consentLog?: string[];
  uwCheck?: {
    at: string;
    month: string;
    eligible: number;
    review: number;
    disclose: number;
  };
}

export type ContractStatus = "유지" | "가입 예정" | "만기" | "해지";

/** 담보 안의 세부 금액 한 줄 — 예: "1종" 10만원. 자료에 없어서 설계사가 증권·약관을 보고 직접 넣는다. */
export interface CoverageDetail {
  label: string;
  /** 원 */
  amount: number;
  /** 이 금액을 어느 분야 합계에 넣을지 */
  category: CoverageCategory;
}

export interface Coverage {
  name: string;
  /** 가입금액(원) */
  amount: number;
  /** YYYY-MM-DD. 종신이면 없음. */
  maturityDate?: string;
  /** 만기·소멸된 담보는 합계에서 뺀다. */
  ended?: boolean;
  /** 설계사가 정한 분야. 없으면 이름으로 자동 분류한다. */
  category?: CoverageCategory;
  /** 있으면 가입금액 대신 이 줄들을 각 분야에 더한다. */
  details?: CoverageDetail[];
  /** 설계사가 직접 넣거나 고친 담보 — 자료(엑셀·보맵)를 다시 가져와도 덮어쓰지 않는다. */
  edited?: boolean;
}

export interface Contract extends Rec {
  customerId: string;
  insurer: string;
  productName: string;
  /** 보험 종류(예: 암보험, 실손의료보험) */
  type?: string;
  status: ContractStatus;
  /** 월 보험료(원) */
  monthlyPremium: number;
  /** 계약일 YYYY-MM-DD */
  startDate?: string;
  maturityDate?: string;
  renewal?: boolean;
  /** 증권번호 */
  policyNumber?: string;
  /** 계약자가 고객 본인이 아닐 때 이름 */
  holderName?: string;
  /** 피보험자가 고객 본인이 아닐 때 이름 */
  insuredName?: string;
  /** 수익자(지정한 경우) */
  beneficiaryName?: string;
  /** 납입 기간 — 적힌 그대로(예: "20년납", "전기납") */
  payPeriod?: string;
  /** 납입 주기 — 적힌 그대로(예: "월납", "연납", "일시납") */
  payCycle?: string;
  /** 리모델링 비교에서 유지 중인 계약을 해지로 볼지. 없으면 유지. */
  remodel?: "해지";
  coverages: Coverage[];
  /** 설계사가 지운 담보 이름 — 자료(엑셀·보맵)를 다시 가져와도 되살리지 않는다. */
  removedCoverages?: string[];
  /** 가져온 곳("sheet" = 엑셀 자료, "bomapp" = 보맵). 있으면 지운 담보 이름을 적어 두어 다시 가져올 때 되살리지 않는다. */
  source?: string;
}

export interface Memo extends Rec {
  customerId: string;
  body: string;
  createdAt: string;
}

export interface Reminder extends Rec {
  /** 없으면 고객과 무관한 내 할 일 */
  customerId?: string;
  /** 알릴 날 YYYY-MM-DD */
  date: string;
  text: string;
  done?: boolean;
}

/**
 * 고객에게 보낸 링크 한 건 — 무엇을 언제 보냈는지 그대로 남긴다(G-30, G-31).
 * 서버에는 읽을 수 없는 암호문만 있고, 누구에게 무엇을 보냈는지는 이 장부에만 있다.
 */
export interface Share extends Rec {
  customerId: string;
  /** 서버의 링크 id(만료·폐기·열람 횟수 조회용) */
  serverId: string;
  createdAt: string;
  /** 설계사가 내용을 확인하고 보내기로 한 시각 */
  approvedAt: string;
  expiresAt: string;
  /** 고객에게 준 주소(`/s/토큰#열쇠`). 폐기하면 지운다. */
  path?: string;
  revokedAt?: string;
  /** 보낸 내용 그대로(features/share 의 ShareSnapshot) */
  snapshot: unknown;
}

/** 설계사 설정. id 는 고정("uw") — 가입 가능 상품 목록에서 숨기거나 고정한 상품 열쇠. */
export interface Pref extends Rec {
  hidden: string[];
  pinned: string[];
}

export interface Book {
  schema: typeof BOOK_SCHEMA;
  customers: Record<string, Customer>;
  contracts: Record<string, Contract>;
  memos: Record<string, Memo>;
  reminders: Record<string, Reminder>;
  prefs: Record<string, Pref>;
  shares: Record<string, Share>;
  /** 지운 레코드 id → 지운 시각. 다른 기기의 옛 사본이 되살리지 못하게 남긴다. */
  tombstones: Record<string, string>;
}

export const COLLECTIONS = [
  "customers",
  "contracts",
  "memos",
  "reminders",
  "prefs",
  "shares",
] as const;
export type Collection = (typeof COLLECTIONS)[number];

export const emptyBook = (): Book => ({
  schema: BOOK_SCHEMA,
  customers: {},
  contracts: {},
  memos: {},
  reminders: {},
  prefs: {},
  shares: {},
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
  // 나중에 생긴 묶음(예: reminders)이 없는 옛 파일은 빈 묶음으로 채운다. 있는데 모양이 다르면 깨진 파일이다.
  for (const key of [...COLLECTIONS, "tombstones"] as const) {
    if (raw[key] === undefined) raw[key] = {};
    else if (!isMap(raw[key])) throw new CorruptBookError(`${key} 형식 오류`);
  }
  // 레코드도 지금 모양으로 맞춘다. 스키마에 필수 칸을 더하면 옛 레코드에는 그 칸이 없으므로,
  // 읽는 이 한 곳에서 채워 화면·계산 코드가 "있다"고 믿고 쓸 수 있게 한다.
  for (const key of COLLECTIONS) {
    for (const rec of Object.values(raw[key] as Record<string, unknown>)) {
      if (
        !isMap(rec) ||
        typeof rec.id !== "string" ||
        typeof rec.updatedAt !== "string"
      ) {
        throw new CorruptBookError(`${key} 레코드 형식 오류`);
      }
      if (
        (key === "customers" || key === "memos") &&
        typeof rec.createdAt !== "string"
      ) {
        rec.createdAt = rec.updatedAt;
      }
      if (key === "contracts" && !Array.isArray(rec.coverages))
        rec.coverages = [];
    }
  }
  return raw as unknown as Book;
}

export const liveCount = (book: Book) =>
  COLLECTIONS.reduce((n, c) => n + Object.keys(book[c]).length, 0);
