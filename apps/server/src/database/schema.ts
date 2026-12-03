import {
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// 판매자 DB: 설계사 계정·세션·구독 입금·판매자 설정만 둔다. 고객 데이터는 여기 없다(BYOD).
const ts = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  googleSub: text("google_sub").notNull().unique(),
  email: text("email").notNull(),
  name: text("name"),
  trialEndsAt: ts("trial_ends_at").notNull(),
  blockedAt: ts("blocked_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const sessions = pgTable("sessions", {
  /** 쿠키 값의 SHA-256. 원문 토큰은 저장하지 않는다. */
  idHash: text("id_hash").primaryKey(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  expiresAt: ts("expires_at").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const payments = pgTable("payments", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  depositorName: text("depositor_name").notNull(),
  amount: integer("amount").notNull(),
  days: integer("days").notNull(),
  confirmedAt: ts("confirmed_at").notNull(),
  confirmedBy: text("confirmed_by").notNull(),
  revertedAt: ts("reverted_at"),
});

/** 판매자 설정은 한 줄(id=1)만 쓴다. */
export const settings = pgTable("settings", {
  id: integer("id").primaryKey().default(1),
  bankAccount: text("bank_account").notNull().default(""),
  contact: text("contact").notNull().default(""),
  monthlyPrice: integer("monthly_price").notNull().default(0),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** 가입 가능 상품 자료팩. 올릴 때마다 한 줄이 쌓이고, 앱은 가장 최근 것을 받는다. */
export const uwPacks = pgTable("uw_packs", {
  id: serial("id").primaryKey(),
  /** 기준월 YYYY-MM */
  month: text("month").notNull(),
  title: text("title").notNull().default(""),
  productCount: integer("product_count").notNull(),
  /** 자료팩 JSON 전체(uw-pack/1) */
  body: jsonb("body").notNull(),
  uploadedBy: text("uploaded_by").notNull(),
  uploadedAt: ts("uploaded_at").notNull(),
});

/**
 * 고객 링크. 브라우저가 암호화한 고객용 스냅샷(암호문)만 둔다 — 열쇠는 링크의 `#` 뒤에만 있어 서버는 내용을 읽지 못한다.
 * 고객 이름 등 식별 정보 칼럼은 두지 않는다.
 */
export const shares = pgTable("shares", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  /** 링크 토큰의 SHA-256. 원문 토큰은 저장하지 않는다. */
  tokenHash: text("token_hash").notNull().unique(),
  /** base64url(iv + AES-GCM 암호문). 폐기하면 비운다. */
  cipher: text("cipher").notNull(),
  expiresAt: ts("expires_at").notNull(),
  revokedAt: ts("revoked_at"),
  viewCount: integer("view_count").notNull().default(0),
  firstViewedAt: ts("first_viewed_at"),
  lastViewedAt: ts("last_viewed_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});
