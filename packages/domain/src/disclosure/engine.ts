// 기간·7일 치료·30일 투약 계산과 레코드 분류. 일반고지 창(3개월·1년·5년)에 묶여 있지 않아
// 상품 매칭 모듈이 임의의 개월 수(24·36·60·120…)로 부를 수 있다. 모두 순수 함수.
import { addDays, addMonths, diffDays } from "../dates";
import { RECHECK_KEYWORDS, SURGERY_KEYWORDS } from "./constants";
import { matchCriticalDiseases } from "./kcd";
import type {
  Boundary,
  CriticalMatch,
  HiraRecord,
  MedicationFinding,
  MedicationFindings,
  TreatmentEpisode,
  WindowOptions,
} from "./types";

type Dated = HiraRecord & { date: string };
const UNKNOWN_DISEASE = "상병 미상";

/**
 * 기준일에서 달력 개월로 거슬러 간, 기간에 **포함되는 첫날**.
 * inclusive(기본)는 정확히 N개월 전 당일, exclusive 는 그 다음 날.
 */
export function windowStart(
  asOfDate: string,
  months: number,
  boundary: Boundary = "inclusive",
): string {
  const start = addMonths(asOfDate, -months);
  return boundary === "exclusive" ? addDays(start, 1) : start;
}

/** 처방일 + 투약일수로 본 복용 기간(끝날 포함). 6/22 에 90일분이면 9/19 까지. */
export function medicationPeriod(
  record: HiraRecord,
): { start: string; end: string } | null {
  if (!record.date || !record.medicationDays) return null;
  return {
    start: record.date,
    end: addDays(record.date, record.medicationDays - 1),
  };
}

/** 진료가 끝난 날 — 퇴원일, 없으면 입원 일수로 셈한 날, 그것도 없으면 시작일. */
export function recordEndDate(record: HiraRecord): string | null {
  if (!record.date) return null;
  let end = record.date;
  if (record.endDate && record.endDate > end) end = record.endDate;
  if (isInpatient(record) && record.days && !record.medicationDays) {
    const byDays = addDays(record.date, record.days - 1);
    if (byDays > end) end = byDays;
  }
  return end;
}

/**
 * 레코드가 "최근 N개월 이내"인지. 시작일이 창 안이면 해당.
 * 약은 복용 기간이 창과 겹치면(처방일이 창보다 앞서도) 해당으로 본다.
 * 기준일보다 뒤 날짜와 날짜 없는 줄은 항상 제외.
 */
export function isInWindow(
  record: HiraRecord,
  asOfDate: string,
  months: number,
  boundary: Boundary = "inclusive",
): record is Dated {
  if (!record.date || record.date > asOfDate) return false;
  const start = windowStart(asOfDate, months, boundary);
  if (record.date >= start) return true;
  const period = medicationPeriod(record);
  return !!period && period.end >= start;
}

export function recordsInWindow(
  records: readonly HiraRecord[],
  asOfDate: string,
  months: number,
  boundary: Boundary = "inclusive",
): Dated[] {
  return records.filter((r): r is Dated =>
    isInWindow(r, asOfDate, months, boundary),
  );
}

/** 시작일은 창 밖인데 입원·진료가 창 시작일을 걸쳐 이어진 레코드(자동 판정에서 빠지므로 따로 확인). */
export function spansWindowStart(
  record: HiraRecord,
  asOfDate: string,
  months: number,
  boundary: Boundary = "inclusive",
): boolean {
  if (isInWindow(record, asOfDate, months, boundary)) return false;
  const end = recordEndDate(record);
  return (
    !!record.date &&
    record.date <= asOfDate &&
    !!end &&
    end >= windowStart(asOfDate, months, boundary)
  );
}

// ── 레코드 분류 ──────────────────────────────────────────────────────

const has = (text: string, words: readonly string[]) =>
  words.some((w) => text.includes(w));

/** 퇴원일이 시작일보다 뒤라서 입원으로 추정한 경우(진료형태에 입원이라고 적히지 않음). */
export function isInferredInpatient(record: HiraRecord): boolean {
  return (
    !/입원|재원|외래|약국/.test(record.visitType) &&
    record.category === "medical" &&
    !!record.date &&
    !!record.endDate &&
    record.endDate > record.date
  );
}

export function isInpatient(record: HiraRecord): boolean {
  return /입원|재원/.test(record.visitType) || isInferredInpatient(record);
}

/** 제왕절개 — 글자 또는 상병코드 O82. */
export function isCesarean(record: HiraRecord): boolean {
  const text = [
    record.visitType,
    record.surgeryName,
    record.detail,
    record.memo,
    ...record.diseases,
  ].join(" ");
  return (
    text.includes("제왕절개") || record.kcd.some((c) => c.startsWith("O82"))
  );
}

/** 수술 — 수술명이 있거나, 진료형태·수술명·진료내역에 수술·시술·절제·적출 글자. 제왕절개 포함. */
export function isSurgery(record: HiraRecord): boolean {
  return (
    !!record.surgeryName ||
    has(`${record.visitType} ${record.detail}`, SURGERY_KEYWORDS) ||
    isCesarean(record)
  );
}

/** 재검사·추가검사 소견 글자가 메모·상병명·수술명·진료내역에 있는지. */
export function isRecheck(record: HiraRecord): boolean {
  return has(
    [record.memo, record.surgeryName, record.detail, ...record.diseases].join(
      " ",
    ),
    RECHECK_KEYWORDS,
  );
}

export function isMedication(record: HiraRecord): boolean {
  return record.category === "medication";
}

export function criticalMatches(
  record: HiraRecord,
  options: { includeOptionalDiseases?: boolean } = {},
): CriticalMatch[] {
  return matchCriticalDiseases(record.kcd, record.diseases, options);
}

// ── 같은 상병 묶기 ───────────────────────────────────────────────────

const squash = (s: string) => s.replace(/\s/g, "").toLowerCase();

/** 같은 병으로 묶는 키 — 상병코드 앞 3자리, 코드가 없으면 상병명. */
export function diseaseKeys(record: HiraRecord): string[] {
  const keys = record.kcd.length
    ? record.kcd.map((c) => c.slice(0, 3))
    : record.diseases.map(squash);
  return [...new Set(keys)];
}

const diseaseLabel = (key: string, records: readonly HiraRecord[]) => {
  const named = records.find(
    (r) => diseaseKeys(r).includes(key) && r.diseases.length === 1,
  );
  const name = named?.diseases[0];
  return name && squash(name) !== key ? `${name}(${key})` : (name ?? key);
};

/**
 * 약 줄의 상병 키. 처방조제·약국 줄에는 병명이 없으므로(`$` 해당없음)
 * 같은 날 병·의원 진료의 상병을 빌린다. 그래도 없으면 '상병 미상' 한 묶음.
 */
function linkedDiseaseKeys(
  record: Dated,
  all: readonly HiraRecord[],
): { keys: string[]; source: readonly HiraRecord[] } {
  const own = diseaseKeys(record);
  if (own.length) return { keys: own, source: [record] };
  const sameDay = all.filter(
    (r) => r.date === record.date && !r.pharmacy && diseaseKeys(r).length,
  );
  const keys = [...new Set(sameDay.flatMap(diseaseKeys))];
  return keys.length
    ? { keys, source: sameDay }
    : { keys: [UNKNOWN_DISEASE], source: [] };
}

const byDate = (a: Dated, b: Dated) =>
  a.date < b.date ? -1 : a.date > b.date ? 1 : a.row - b.row;

function groupBy<T>(items: readonly T[], keysOf: (item: T) => string[]) {
  const groups = new Map<string, T[]>();
  for (const item of items)
    for (const key of keysOf(item)) {
      const group = groups.get(key);
      if (group) group.push(item);
      else groups.set(key, [item]);
    }
  return groups;
}

/** 날짜순 레코드를 "앞 기록이 끝난 날 ~ 다음 기록 시작일" 간격이 gapDays 이하면 한 줄로 잇는다. */
function chain(
  sorted: readonly Dated[],
  gapDays: number,
  endOf: (r: Dated) => string,
): Dated[][] {
  const chains: Dated[][] = [];
  let current: Dated[] = [];
  let currentEnd = "";
  for (const r of sorted) {
    if (current.length && diffDays(currentEnd, r.date) <= gapDays) {
      current.push(r);
    } else {
      current = [r];
      chains.push(current);
      currentEnd = "";
    }
    const end = endOf(r);
    if (end > currentEnd) currentEnd = end;
  }
  return chains;
}

const maxEnd = (records: readonly Dated[], endOf: (r: Dated) => string) =>
  records.reduce((max, r) => (endOf(r) > max ? endOf(r) : max), "");

// ── 계속하여 7일 이상 치료 ───────────────────────────────────────────

export type TreatmentOptions = WindowOptions & {
  /** 같은 상병 방문을 이어 붙이는 최대 간격(기본 7) */
  gapDays?: number;
  /** 이 일수 이상인 묶음만 돌려준다(기본 7) */
  minDays?: number;
};

/**
 * 같은 기관 + 같은 상병의 기록을 간격 gapDays 이내로 이어 붙인 치료 묶음 중 minDays 이상인 것.
 * 일수는 모든 기록에 처방·입원 일수가 있으면 합계, 아니면 첫 방문~마지막 방문.
 * 합산으로만 나온 값이므로 "계속 치료"의 확정 근거로 쓰지 말 것 — 본인 확인 대상이다.
 */
export function treatmentEpisodes(
  records: readonly HiraRecord[],
  options: TreatmentOptions,
): TreatmentEpisode[] {
  const { asOfDate, months, boundary, gapDays = 7, minDays = 7 } = options;
  const pool = recordsInWindow(records, asOfDate, months, boundary).filter(
    (r) => !r.pharmacy && (r.category === "medical" || diseaseKeys(r).length),
  );
  const endOf = (r: Dated) => recordEndDate(r) ?? r.date;
  const groups = groupBy(pool, (r) => {
    const keys = diseaseKeys(r);
    return (keys.length ? keys : [UNKNOWN_DISEASE]).map(
      (k) => `${r.institution}\u0000${k}`,
    );
  });
  const episodes: TreatmentEpisode[] = [];
  for (const [groupKey, group] of groups) {
    const diseaseKey = groupKey.split("\u0000")[1] ?? UNKNOWN_DISEASE;
    for (const visits of chain([...group].sort(byDate), gapDays, endOf)) {
      const first = visits[0];
      if (!first) continue;
      const endDate = maxEnd(visits, endOf);
      const spanDays = diffDays(first.date, endDate) + 1;
      const sumDays = visits.every((r) => r.days !== null)
        ? visits.reduce((sum, r) => sum + (r.days ?? 0), 0)
        : null;
      const days = sumDays ?? spanDays;
      if (days < minDays) continue;
      episodes.push({
        institution: first.institution,
        diseaseKey,
        label: diseaseLabel(diseaseKey, visits),
        startDate: first.date,
        endDate,
        days,
        sumDays,
        spanDays,
        basis: sumDays !== null ? "prescription_days_sum" : "visit_span",
        visits: visits.length,
        rows: visits.map((r) => r.row),
        records: visits,
      });
    }
  }
  return episodes.sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
}

// ── 계속하여 30일 이상 투약 ──────────────────────────────────────────

export type MedicationOptions = WindowOptions & {
  /** 같은 약 처방을 이어 붙이는 최대 간격(기본 30) */
  gapDays?: number;
  /** 이 일수 이상만 돌려준다(기본 30) */
  minDays?: number;
  /** 투약일수 자료가 없을 때 "같은 병으로 약국 조제 N회 이상"을 확인 대상으로 올리는 기준(기본 3) */
  pharmacyVisitThreshold?: number;
};

const drugKeys = (r: HiraRecord) => [
  ...new Set((r.ingredients.length ? r.ingredients : r.drugs).map(squash)),
];

function finding(
  kind: MedicationFinding["kind"],
  basis: MedicationFinding["basis"],
  key: string,
  label: string,
  records: readonly Dated[],
): MedicationFinding {
  const sorted = [...records].sort(byDate);
  const days = sorted.every((r) => r.medicationDays !== null)
    ? sorted.reduce((sum, r) => sum + (r.medicationDays ?? 0), 0)
    : null;
  return {
    kind,
    basis,
    key,
    label,
    totalDays: days,
    count: sorted.length,
    startDate: sorted[0]?.date ?? "",
    endDate: maxEnd(sorted, (r) => medicationPeriod(r)?.end ?? r.date),
    rows: sorted.map((r) => r.row),
    records: sorted,
  };
}

/**
 * 30일 이상 투약 후보를 네 갈래로 나눠 돌려준다. 어느 것도 "계속 복용"의 확정 근거가 아니다.
 * - single: 한 번에 minDays 이상 처방
 * - accumulated: 같은 약(성분) 처방 2건 이상을 간격 gapDays 이내로 이어 붙인 합계
 * - sameDisease: 같은 상병으로 받은 처방 2건 이상의 누적 합계
 * - pharmacyVisits: 투약일수 자료가 없는 약국 조제가 같은 상병으로 N회 이상(기본진료 자료만 있을 때)
 */
export function medication30dFindings(
  records: readonly HiraRecord[],
  options: MedicationOptions,
): MedicationFindings {
  const {
    asOfDate,
    months,
    boundary,
    gapDays = 30,
    minDays = 30,
    pharmacyVisitThreshold = 3,
  } = options;
  const inWindow = recordsInWindow(records, asOfDate, months, boundary);
  const withDays = inWindow.filter((r) => r.medicationDays !== null);
  const total = (rs: readonly Dated[]) =>
    rs.reduce((sum, r) => sum + (r.medicationDays ?? 0), 0);
  const periodEnd = (r: Dated) => medicationPeriod(r)?.end ?? r.date;
  const drugLabel = (r: HiraRecord) =>
    r.drugs[0] ?? r.ingredients[0] ?? "약품명 없음";

  const single = withDays
    .filter((r) => (r.medicationDays ?? 0) >= minDays)
    .sort(byDate)
    .map((r) =>
      finding(
        "single",
        "single_prescription_days",
        drugKeys(r)[0] ?? "",
        drugLabel(r),
        [r],
      ),
    );

  const accumulated: MedicationFinding[] = [];
  for (const [key, group] of groupBy(withDays, drugKeys))
    for (const links of chain([...group].sort(byDate), gapDays, periodEnd)) {
      const first = links[0];
      // 한 건짜리는 single 에만 넣는다(이중 계상 방지).
      if (first && links.length >= 2 && total(links) >= minDays)
        accumulated.push(
          finding(
            "accumulated",
            "prescription_days_chain",
            key,
            drugLabel(first),
            links,
          ),
        );
    }

  const linked = (r: Dated) => linkedDiseaseKeys(r, records);
  const labelFor = (key: string, group: readonly Dated[]) =>
    key === UNKNOWN_DISEASE
      ? key
      : diseaseLabel(
          key,
          group.flatMap((r) => linked(r).source),
        );

  const sameDisease: MedicationFinding[] = [];
  for (const [key, group] of groupBy(withDays, (r) => linked(r).keys))
    if (group.length >= 2 && total(group) >= minDays)
      sameDisease.push(
        finding(
          "sameDisease",
          "same_disease_days_sum",
          key,
          labelFor(key, group),
          group,
        ),
      );

  // 같은 날 투약일수 자료(처방조제)가 있는 조제는 일수로 이미 계산되므로 뺀다.
  const datesWithDays = new Set(withDays.map((r) => r.date));
  const dispensed = inWindow.filter(
    (r) =>
      r.pharmacy && r.medicationDays === null && !datesWithDays.has(r.date),
  );
  const pharmacyVisits: MedicationFinding[] = [];
  for (const [key, group] of groupBy(dispensed, (r) => linked(r).keys))
    if (group.length >= pharmacyVisitThreshold)
      pharmacyVisits.push(
        finding(
          "pharmacyVisits",
          "pharmacy_visit_count",
          key,
          labelFor(key, group),
          group,
        ),
      );

  return { single, accumulated, sameDisease, pharmacyVisits };
}
