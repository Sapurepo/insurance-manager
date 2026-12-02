import { z } from "zod";

import type {
  Book,
  Contract,
  ContractStatus,
  Coverage,
  Customer,
} from "./book";

// 보맵(설계사용) 내보내기 파일 → 장부. 필요한 칸만 읽고 나머지(리포트 PDF 등)는 버린다.
const rider = z.object({
  name: z.string(),
  joinAmount: z.number(),
  maturityDate: z.string().nullish(),
  contractStatus: z.string().nullish(),
  isMyContract: z.boolean().nullish(),
});

const policy = z.object({
  insuranceId: z.number(),
  insurerName: z.string(),
  productName: z.string(),
  insuranceStatus: z.string(),
  insuranceType: z.string().nullish(),
  issueDate: z.string().nullish(),
  maturityDate: z.string().nullish(),
  isRenewal: z.boolean().nullish(),
  monthlyPaymentAmount: z.number().nullish(),
  primaryInsuredName: z.string().nullish(),
  isPrimaryInsuredMyself: z.boolean().nullish(),
  riders: z.array(rider).default([]),
});

const fileSchema = z.object({
  source: z.literal("bomapp-planner"),
  version: z.literal(1),
  customers: z.array(
    z.object({
      memberId: z.number(),
      name: z.string().min(1),
      birthDate: z.string().nullish(),
      gender: z.string().nullish(),
      policies: z.array(policy).default([]),
    }),
  ),
});

export class BomappFormatError extends Error {
  constructor() {
    super("보맵에서 내보낸 파일이 아니거나 지원하지 않는 형식이에요.");
  }
}

const STATUS: Record<string, ContractStatus> = { 정상: "유지", 만기: "만기" };

/** 종신은 9999-12-31 로 온다 — 만기 없음으로 본다. */
const day = (value?: string | null) =>
  value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !value.startsWith("9999")
    ? value
    : undefined;

export interface ImportSummary {
  customers: number;
  contracts: number;
  coverages: number;
}

/**
 * 같은 파일을 다시 가져오면 같은 고객·계약을 덮어쓴다(id 를 보맵 번호로 만든다).
 * 앱에서 적은 연락처·메모·연락 기록·리모델링 표시는 지키고, 보맵이 아는 칸만 새 값으로 바꾼다.
 */
export function importBomapp(
  book: Book,
  json: unknown,
  now: string,
): { book: Book; summary: ImportSummary } {
  const parsed = fileSchema.safeParse(json);
  if (!parsed.success) throw new BomappFormatError();

  const customers = { ...book.customers };
  const contracts = { ...book.contracts };
  const summary: ImportSummary = { customers: 0, contracts: 0, coverages: 0 };

  for (const c of parsed.data.customers) {
    const customerId = `bomapp-m${c.memberId}`;
    const prev: Partial<Customer> = customers[customerId] ?? {};
    customers[customerId] = {
      ...prev,
      id: customerId,
      name: c.name,
      birthDate: day(c.birthDate) ?? prev.birthDate,
      gender: c.gender === "M" || c.gender === "F" ? c.gender : prev.gender,
      createdAt: prev.createdAt ?? now,
      updatedAt: now,
    };
    summary.customers += 1;

    for (const p of c.policies) {
      const id = `bomapp-p${p.insuranceId}`;
      const active = p.insuranceStatus === "정상";
      const prevContract = contracts[id];
      // 설계사가 직접 고치거나 넣은 담보는 지키고, 지운 담보는 되살리지 않는다.
      const kept = (prevContract?.coverages ?? []).filter((c) => c.edited);
      const keptNames = new Set(kept.map((c) => c.name));
      const removed = new Set(prevContract?.removedCoverages ?? []);
      const coverages: Coverage[] = [
        ...p.riders
          // 다른 피보험자 몫의 특약은 이 고객의 보장이 아니다.
          .filter((r) => r.isMyContract !== false)
          .filter((r) => !keptNames.has(r.name) && !removed.has(r.name))
          .map((r) => ({
            name: r.name,
            amount: r.joinAmount,
            maturityDate: day(r.maturityDate),
            ...(active && r.contractStatus === "정상" ? {} : { ended: true }),
          })),
        ...kept,
      ];
      contracts[id] = {
        id,
        customerId,
        insurer: p.insurerName,
        productName: p.productName,
        type: p.insuranceType ?? undefined,
        status: STATUS[p.insuranceStatus] ?? "해지",
        monthlyPremium: p.monthlyPaymentAmount ?? 0,
        startDate: day(p.issueDate),
        maturityDate: day(p.maturityDate),
        renewal: p.isRenewal ?? undefined,
        insuredName:
          p.isPrimaryInsuredMyself === false
            ? (p.primaryInsuredName ?? undefined)
            : undefined,
        remodel: prevContract?.remodel,
        coverages,
        removedCoverages: prevContract?.removedCoverages,
        source: "bomapp",
        updatedAt: now,
      } satisfies Contract;
      summary.contracts += 1;
      summary.coverages += coverages.length;
    }
  }
  return { book: { ...book, customers, contracts }, summary };
}
