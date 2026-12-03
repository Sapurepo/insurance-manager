import type { Book, Contract, ContractStatus } from "./book";

// 장부 전체를 훑어 보는 계산 — 계약 리스트, 실적, 달력. 전부 장부에서 그때그때 계산하고 따로 저장하지 않는다.

export interface ContractRow {
  contract: Contract;
  customerName: string;
}

/** 전체 계약. 검색어는 고객명·보험사·상품명·증권번호·계약자·피보험자·수익자에서 찾는다. 최근 계약일 순. */
export function listContracts(
  book: Book,
  filter: { query?: string; status?: ContractStatus | "" } = {},
): ContractRow[] {
  const q = filter.query?.trim().toLowerCase();
  return Object.values(book.contracts)
    .flatMap((contract) => {
      const customerName = book.customers[contract.customerId]?.name;
      if (!customerName) return [];
      if (filter.status && contract.status !== filter.status) return [];
      const haystack = [
        customerName,
        contract.insurer,
        contract.productName,
        contract.policyNumber,
        contract.holderName,
        contract.insuredName,
        contract.beneficiaryName,
      ]
        .join("\n")
        .toLowerCase();
      return !q || haystack.includes(q) ? [{ contract, customerName }] : [];
    })
    .sort(
      (a, b) =>
        (b.contract.startDate ?? "").localeCompare(
          a.contract.startDate ?? "",
        ) || a.customerName.localeCompare(b.customerName, "ko"),
    );
}

export interface Tally {
  count: number;
  /** 월 보험료 합계(원) */
  premium: number;
}

export interface Performance {
  /** 1월~12월 */
  months: Tally[];
  insurers: (Tally & { insurer: string })[];
  total: Tally;
}

/** 실적으로 세는 계약: 계약일이 있고 아직 "가입 예정"이 아닌 것. 나중에 해지·만기가 돼도 그 달의 실적이다. */
const counted = (c: Contract) => !!c.startDate && c.status !== "가입 예정";

/** 실적이 있는 해(최근 순). 없으면 올해만. */
export function performanceYears(book: Book, thisYear: number): number[] {
  const years = new Set([thisYear]);
  for (const c of Object.values(book.contracts))
    if (counted(c)) years.add(Number(c.startDate!.slice(0, 4)));
  return [...years].sort((a, b) => b - a);
}

/** 그 해 계약일 기준 신계약 건수·월 보험료 합계 — 월별, 보험사별. */
export function performance(book: Book, year: number): Performance {
  const months: Tally[] = Array.from({ length: 12 }, () => ({
    count: 0,
    premium: 0,
  }));
  const insurers = new Map<string, Tally>();
  const total: Tally = { count: 0, premium: 0 };
  for (const c of Object.values(book.contracts)) {
    if (!counted(c) || !c.startDate!.startsWith(`${year}-`)) continue;
    if (!book.customers[c.customerId]) continue;
    const insurer = insurers.get(c.insurer) ?? { count: 0, premium: 0 };
    insurers.set(c.insurer, insurer);
    for (const t of [
      months[Number(c.startDate!.slice(5, 7)) - 1]!,
      insurer,
      total,
    ]) {
      t.count += 1;
      t.premium += c.monthlyPremium;
    }
  }
  return {
    months,
    total,
    insurers: [...insurers]
      .map(([insurer, t]) => ({ insurer, ...t }))
      .sort((a, b) => b.premium - a.premium || b.count - a.count),
  };
}

export type CalendarKind = "todo" | "reminder" | "maturity" | "birthday";

export interface CalendarEvent {
  /** YYYY-MM-DD */
  date: string;
  kind: CalendarKind;
  text: string;
  customerId?: string;
  /** 할 일·알림이면 그 레코드 id */
  reminderId?: string;
  done?: boolean;
}

/** 그 달(YYYY-MM)의 일정: 내 할 일, 고객 알림, 유지 계약 만기, 고객 생일. 날짜 순. */
export function calendarEvents(book: Book, month: string): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  for (const r of Object.values(book.reminders)) {
    if (!r.date.startsWith(month)) continue;
    const customer = r.customerId ? book.customers[r.customerId] : undefined;
    if (r.customerId && !customer) continue;
    events.push({
      date: r.date,
      kind: customer ? "reminder" : "todo",
      text: customer ? `${customer.name} · ${r.text}` : r.text,
      customerId: customer?.id,
      reminderId: r.id,
      done: r.done,
    });
  }
  for (const c of Object.values(book.contracts)) {
    const customer = book.customers[c.customerId];
    if (customer && c.status === "유지" && c.maturityDate?.startsWith(month))
      events.push({
        date: c.maturityDate,
        kind: "maturity",
        text: `${customer.name} · 만기 · ${c.insurer} ${c.productName}`,
        customerId: customer.id,
      });
  }
  for (const customer of Object.values(book.customers)) {
    if (customer.birthDate?.slice(5, 7) !== month.slice(5)) continue;
    // 2/29 생일은 평년에 2/28 로 본다.
    const last = new Date(
      Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0),
    ).getUTCDate();
    const day = Math.min(Number(customer.birthDate.slice(8)), last);
    events.push({
      date: `${month}-${String(day).padStart(2, "0")}`,
      kind: "birthday",
      text: `${customer.name} · 생일`,
      customerId: customer.id,
    });
  }
  return events.sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.text.localeCompare(b.text, "ko"),
  );
}
