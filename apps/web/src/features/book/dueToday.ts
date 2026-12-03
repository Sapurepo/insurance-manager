import type { Book, Contract, Customer } from "./book";
import { addMonths, diffDays, nextAnnual } from "@insurance/domain/dates";

// 오늘 연락할 고객 — 계약일·생일 기준 신호. (링크 미열람·재열람 신호는 고객 링크 단계에서 더한다.)
export type DueKind =
  "twoYear" | "maturity" | "ageUp" | "birthday" | "reminder" | "quiet";

export const DUE_LABEL: Record<DueKind, string> = {
  twoYear: "가입 2년 1개월",
  maturity: "만기",
  ageUp: "상령일",
  birthday: "생일",
  reminder: "알림",
  quiet: "30일 연락 없음",
};

export interface DueItem {
  /** 처리 기록 키 — 같은 신호를 한 번 처리하면 다시 뜨지 않는다. */
  key: string;
  kind: DueKind;
  customerId: string;
  customerName: string;
  /** 기준이 되는 날 YYYY-MM-DD */
  date: string;
  /** 오늘부터 남은 날. 지났으면 음수. */
  dday: number;
  /** 보험·담보 이름이나 알림 내용 */
  detail: string;
  reminderId?: string;
}

const WITHIN = { twoYear: 30, maturity: 30, ageUp: 30, birthday: 7 } as const;
const QUIET_DAYS = 30;

const inWindow = (date: string, today: string, days: number) => {
  const d = diffDays(today, date);
  return d >= 0 && d <= days;
};

function contractSignals(
  contract: Contract,
  customer: Customer,
  today: string,
): DueItem[] {
  if (contract.status !== "유지") return [];
  const base = { customerId: customer.id, customerName: customer.name };
  const items: DueItem[] = [];
  const product = `${contract.insurer} ${contract.productName}`;

  if (contract.startDate) {
    const date = addMonths(contract.startDate, 25);
    if (inWindow(date, today, WITHIN.twoYear)) {
      items.push({
        ...base,
        kind: "twoYear",
        key: `twoYear:${contract.id}`,
        date,
        dday: diffDays(today, date),
        detail: product,
      });
    }
  }
  // 같은 날 끝나는 담보가 여럿이면 한 줄로 묶는다.
  const ending = new Map<string, string[]>();
  for (const cov of contract.coverages) {
    if (
      !cov.ended &&
      cov.maturityDate &&
      inWindow(cov.maturityDate, today, WITHIN.maturity)
    ) {
      ending.set(cov.maturityDate, [
        ...(ending.get(cov.maturityDate) ?? []),
        cov.name,
      ]);
    }
  }
  if (
    contract.maturityDate &&
    inWindow(contract.maturityDate, today, WITHIN.maturity) &&
    !ending.has(contract.maturityDate)
  ) {
    ending.set(contract.maturityDate, []);
  }
  for (const [date, names] of ending) {
    const detail = names.length
      ? `${product} · ${names[0]}${names.length > 1 ? ` 외 ${names.length - 1}건` : ""}`
      : product;
    items.push({
      ...base,
      kind: "maturity",
      key: `maturity:${contract.id}:${date}`,
      date,
      dday: diffDays(today, date),
      detail,
    });
  }
  return items;
}

/** 오늘 연락할 고객 목록. 급한 순(남은 날이 적은 순)으로. */
export function dueToday(book: Book, today: string): DueItem[] {
  const items: DueItem[] = [];
  for (const customer of Object.values(book.customers)) {
    const base = { customerId: customer.id, customerName: customer.name };
    const year = today.slice(0, 4);

    if (customer.birthDate) {
      const md = customer.birthDate.slice(5);
      const birthday = nextAnnual(md, today);
      if (inWindow(birthday, today, WITHIN.birthday)) {
        items.push({
          ...base,
          kind: "birthday",
          key: `birthday:${birthday}`,
          date: birthday,
          dday: diffDays(today, birthday),
          detail: "",
        });
      }
      // 상령일 = 생일 6개월 뒤(보험나이가 한 살 오르는 날). 그 전에 가입해야 보험료가 덜 오른다.
      const ageUpMd = addMonths(`${year}-${md}`, 6).slice(5);
      const ageUp = nextAnnual(ageUpMd, today);
      if (inWindow(ageUp, today, WITHIN.ageUp)) {
        items.push({
          ...base,
          kind: "ageUp",
          key: `ageUp:${ageUp}`,
          date: ageUp,
          dday: diffDays(today, ageUp),
          detail: "",
        });
      }
    }

    const last = customer.lastContactAt ?? customer.createdAt.slice(0, 10);
    const quietFor = diffDays(last, today);
    if (quietFor >= QUIET_DAYS) {
      items.push({
        ...base,
        kind: "quiet",
        key: `quiet:${last}`,
        date: last,
        dday: -quietFor,
        detail: `${quietFor}일째`,
      });
    }
  }

  for (const contract of Object.values(book.contracts)) {
    const customer = book.customers[contract.customerId];
    if (customer) items.push(...contractSignals(contract, customer, today));
  }

  for (const r of Object.values(book.reminders)) {
    // 고객 없는 내 할 일은 달력에서만 보여 준다.
    const customer = r.customerId ? book.customers[r.customerId] : undefined;
    if (customer && !r.done && r.date <= today) {
      items.push({
        customerId: customer.id,
        customerName: customer.name,
        kind: "reminder",
        key: `reminder:${r.id}`,
        date: r.date,
        dday: diffDays(today, r.date),
        detail: r.text,
        reminderId: r.id,
      });
    }
  }

  return items
    .filter((i) => !book.customers[i.customerId]?.handled?.[i.key])
    .sort(
      (a, b) =>
        a.dday - b.dday || a.customerName.localeCompare(b.customerName, "ko"),
    );
}

const md = (date: string) =>
  `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;

/** 카톡에 붙여 넣을 멘트. AI 가 아니라 정해진 규칙으로 만든다 — 진단·가입 가능 여부를 말하지 않는다. */
export function dueMessage(item: DueItem, planner: string) {
  const hi = `${item.customerName} 님, 안녕하세요. ${planner}입니다.`;
  switch (item.kind) {
    case "twoYear":
      return `${hi} ${item.detail} 가입하신 지 곧 2년 1개월(${md(item.date)})이 되어 안부 겸 연락드렸어요. 그동안 바뀐 점이나 궁금한 점이 있으면 편하게 말씀해 주세요.`;
    case "maturity":
      return `${hi} ${item.detail} 보장이 ${md(item.date)}에 끝나서 미리 알려드려요. 이어서 준비할 부분이 있는지 같이 살펴봐 드릴게요.`;
    case "ageUp":
      return `${hi} ${md(item.date)}이 지나면 보험나이가 한 살 올라가요. 살펴보시던 보장이 있으면 그 전에 안내해 드릴게요.`;
    case "birthday":
      return `${item.customerName} 님, ${md(item.date)} 생일을 진심으로 축하드려요! 건강하고 행복한 한 해 보내세요. ${planner} 드림`;
    case "reminder":
      return `${hi} ${item.detail}`;
    case "quiet":
      return `${hi} 오랜만에 안부 여쭤요. 요즘 건강은 어떠세요? 보험 관련해서 궁금한 점이 생기면 언제든 편하게 연락 주세요.`;
  }
}
