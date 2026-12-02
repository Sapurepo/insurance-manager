import { addDays, addMonths, todayKst } from "../dates";
import {
  BADGE,
  HIRA_DATA_LIMITS,
  LIMITATION_TEXT,
  SIMPLIFIED_PRODUCTS,
  STANDARD_DISCLAIMER,
  VERSION,
} from "./constants";
import {
  criticalMatches,
  isCesarean,
  isInpatient,
  isMedication,
  isRecheck,
  isSurgery,
  medication30dFindings,
  medicationPeriod,
  recordEndDate,
  recordsInWindow,
  spansWindowStart,
  treatmentEpisodes,
  windowStart,
} from "./engine";
import { parseDate, parseHiraRecords } from "./parse";
import type {
  AnalyzeOptions,
  BoundaryOverlap,
  CategoryResult,
  CriticalMatch,
  CustomerCheckItem,
  DisclosureItem,
  DisclosureResult,
  EvaluateOptions,
  Flag,
  HiraInput,
  HiraRecord,
  Hits,
  Judgement,
  LimitationCode,
  Medication30d,
  ParseResult,
  SimplifiedProductDef,
  SimplifiedProductId,
  SimplifiedQuestion,
  SimplifiedResult,
  Treatment7d,
  Warning,
  WindowResult,
} from "./types";

type Dated = HiraRecord & { date: string };
type Kind = "plain" | "treatment7d" | "medication30d";

const LOOKBACK_MONTHS = HIRA_DATA_LIMITS.medical.lookbackYears * 12;
const uniq = <T>(xs: readonly T[]) => [...new Set(xs)];
const limitationText = (codes: readonly LimitationCode[]) =>
  codes.map((c) => LIMITATION_TEXT[c]).join(" ");

/**
 * 판정 상태를 붙인다. 0건을 '없음'으로, 합산 값을 '해당'으로 확정하지 않는 것이 이 함수의 일.
 */
function judge(
  asOfDate: string,
  start: string,
  hit: boolean,
  kind: Kind = "plain",
  extra: readonly LimitationCode[] = [],
): Judgement {
  const medicalCoverageStart = addMonths(asOfDate, -LOOKBACK_MONTHS);
  const beyond = start < medicalCoverageStart;
  const coverage = {
    medicalCoverageStart,
    claimDelayCutoff: addMonths(
      asOfDate,
      -HIRA_DATA_LIMITS.medical.claimDelayMonths,
    ),
    beforeLookbackLimit: beyond,
    uncoveredFrom: beyond ? start : null,
    uncoveredTo: beyond ? addDays(medicalCoverageStart, -1) : null,
  };
  const missing: LimitationCode[] = ["CLAIM_DELAY", "NON_COVERED_MISSING"];
  const uncovered = `${coverage.uncoveredFrom} ~ ${coverage.uncoveredTo}`;

  let status: Judgement["status"];
  let reasons: LimitationCode[];
  let badgeText: string;
  let reviewNote: string;
  if (kind === "treatment7d") {
    status = "REVIEW_NEEDED";
    reasons = ["TREATMENT_7D_REVIEW", ...missing];
    badgeText = BADGE.review;
    reviewNote = hit
      ? "방문 기록을 이어 붙여 계산한 결과입니다. 같은 병으로 7일 이상 실제로 계속 치료받았는지 본인에게 확인해 주세요."
      : "조회자료로는 7일 이상 이어진 치료가 보이지 않습니다. 같은 병으로 7일 이상 계속 치료받은 적이 있는지 본인에게 확인해 주세요.";
  } else if (kind === "medication30d") {
    status = "REVIEW_NEEDED";
    reasons = ["MEDICATION_30D_REVIEW", "MEDICATION_1Y_LIMIT", ...missing];
    badgeText = BADGE.review;
    reviewNote = hit
      ? "처방일수·조제 횟수로 계산한 결과입니다. 같은 약을 30일 이상 실제로 계속 복용했는지 본인에게 확인해 주세요."
      : "조회자료로는 30일 이상 투약이 보이지 않습니다. 약 자료는 최근 1년분뿐이니 30일 이상 계속 복용한 약이 있는지 본인에게 확인해 주세요.";
  } else if (hit) {
    status = "HIT";
    reasons = beyond ? ["HIRA_LOOKBACK_LIMIT", ...missing] : [];
    badgeText = beyond ? BADGE.hitPartial : BADGE.hit;
    reviewNote = beyond
      ? `${uncovered} 기간은 조회되지 않았습니다. 그 기간에도 해당 이력이 있는지 본인에게 확인해 주세요.`
      : "조회된 기록이 맞는지 본인에게 확인해 주세요.";
  } else if (beyond) {
    status = "OUT_OF_COVERAGE";
    reasons = ["HIRA_LOOKBACK_LIMIT", ...missing];
    badgeText = BADGE.out;
    reviewNote = `${uncovered} 기간은 심평원에서 조회되지 않습니다. 그 기간의 이력은 본인에게 직접 확인해 주세요.`;
  } else {
    status = "NONE_IN_COVERAGE";
    reasons = [...missing];
    badgeText = BADGE.none;
    reviewNote =
      "조회자료에는 없습니다. 최근 3개월 진료나 비급여 진료가 있었는지 본인에게 확인해 주세요.";
  }
  if (beyond && !reasons.includes("HIRA_LOOKBACK_LIMIT"))
    reasons.unshift("HIRA_LOOKBACK_LIMIT");
  reasons = uniq([...reasons, ...extra]);
  const confirmedHit = status === "HIT" && !beyond;
  return {
    status,
    hit,
    needsManualCheck: !confirmedHit,
    autoConfirmed: confirmedHit,
    dataLimitationReason: reasons,
    dataLimitationText: limitationText(reasons),
    reviewNote,
    badgeText,
    coverage,
  };
}

function resolveAsOf(
  value: EvaluateOptions["asOfDate"],
  warnings: Warning[],
): string {
  if (value === undefined) return todayKst();
  const parsed = parseDate(value);
  if (parsed) return parsed;
  warnings.push({
    code: "BAD_AS_OF_DATE",
    message: "기준일을 읽지 못해 오늘 날짜로 계산했습니다.",
  });
  return todayKst();
}

/**
 * 파싱한 레코드로 일반고지(3개월·1년·5년)와 간편고지 3종을 정리한다.
 * 결과는 "볼 대상을 줄여 주는" 참고자료다 — 7일 치료·30일 투약은 항상 REVIEW_NEEDED,
 * 0건은 NONE_IN_COVERAGE, 5년보다 앞선 구간은 OUT_OF_COVERAGE 로 남긴다.
 */
export function evaluateDisclosure(
  parsed: ParseResult | readonly HiraRecord[],
  options: EvaluateOptions = {},
): DisclosureResult {
  const isResult = (p: typeof parsed): p is ParseResult => !Array.isArray(p);
  const records = isResult(parsed) ? parsed.records : parsed;
  const warnings: Warning[] = isResult(parsed) ? [...parsed.warnings] : [];
  const asOfDate = resolveAsOf(options.asOfDate, warnings);
  const boundary = options.boundary ?? "inclusive";
  const critOptions = {
    includeOptionalDiseases: options.includeOptionalDiseases,
  };

  const dated = records.filter((r): r is Dated => r.date !== null);
  const future = dated.filter((r) => r.date > asOfDate);
  const usable = dated.filter((r) => r.date <= asOfDate);
  for (const r of future)
    warnings.push({
      code: "FUTURE_DATE",
      row: r.row,
      message: `${r.row}번째 줄(${r.date})은 기준일보다 뒤라서 판정에서 뺐습니다.`,
    });

  const criticalOf = (r: HiraRecord) => criticalMatches(r, critOptions);
  const toItem = (r: Dated): DisclosureItem => {
    const period = medicationPeriod(r);
    const end = recordEndDate(r) ?? r.date;
    const text = [
      r.date,
      r.institution,
      r.visitType || (isMedication(r) ? "투약" : ""),
      r.diseases.join(", ") || r.kcd.join(", "),
      r.drugs.join(", "),
      r.days !== null ? `${r.days}일` : "",
      period && period.end > r.date ? `복용 ~${period.end}` : "",
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      row: r.row,
      date: r.date,
      endDate: end > r.date ? end : r.endDate,
      institution: r.institution,
      category: r.category,
      visitType: r.visitType,
      kcd: [...r.kcd],
      diseases: [...r.diseases],
      drugs: [...r.drugs],
      days: r.days,
      cesarean: isCesarean(r),
      critical: criticalOf(r).map((m) => m.disease),
      text,
    };
  };
  const hits = (rs: readonly Dated[]): Hits => ({
    hit: rs.length > 0,
    count: rs.length,
    items: rs.map(toItem),
  });
  const inWindow = (months: number) =>
    recordsInWindow(usable, asOfDate, months, boundary);
  const windowResult = (
    months: number,
    rs: readonly Dated[],
    extra: readonly LimitationCode[] = [],
  ): WindowResult => {
    const start = windowStart(asOfDate, months, boundary);
    return {
      ...judge(asOfDate, start, rs.length > 0, "plain", extra),
      ...hits(rs),
      months,
      windowStart: start,
      windowEnd: asOfDate,
    };
  };
  const category = (months: number, rs: readonly Dated[]): CategoryResult => ({
    ...judge(asOfDate, windowStart(asOfDate, months, boundary), rs.length > 0),
    ...hits(rs),
  });
  const flag = (j: Judgement & { count: number }): Flag => ({
    status: j.status,
    hit: j.hit,
    needsManualCheck: j.needsManualCheck,
    autoConfirmed: j.autoConfirmed,
    dataLimitationReason: j.dataLimitationReason,
    dataLimitationText: j.dataLimitationText,
    reviewNote: j.reviewNote,
    badgeText: j.badgeText,
    coverage: j.coverage,
    count: j.count,
  });

  // ── 일반고지 ──────────────────────────────────────────────────────
  const r3 = inWindow(3);
  const r12 = inWindow(12);
  const r60 = inWindow(60);
  const start60 = windowStart(asOfDate, 60, boundary);

  const med3 = r3.filter(isMedication);
  const m3 = {
    ...windowResult(3, r3),
    categories: {
      "진찰·검사": r3.filter(
        (r) => !isInpatient(r) && !isSurgery(r) && !isMedication(r),
      ).length,
      입원: r3.filter(isInpatient).length,
      수술: r3.filter(isSurgery).length,
      투약: med3.length,
    },
    medication: hits(med3),
  };
  const y1 = {
    ...windowResult(12, r12.filter(isRecheck)),
    note: "메모·상병명·수술명·진료내역에 재검사·추가검사 글자가 있는 기록만 찾습니다. 글자가 없어도 소견을 들었을 수 있으니 본인에게 확인해 주세요.",
  };

  const inpatient60 = r60.filter(isInpatient);
  const surgery60 = r60.filter(isSurgery);
  const critical60 = r60.filter((r) => criticalOf(r).length > 0);
  const matchesOf = (rs: readonly Dated[]) => {
    const seen = new Map<string, CriticalMatch>();
    for (const m of rs.flatMap(criticalOf))
      if (seen.get(m.id)?.via !== "code") seen.set(m.id, m);
    return [...seen.values()];
  };

  const episodes = treatmentEpisodes(usable, {
    asOfDate,
    months: 60,
    boundary,
    gapDays: options.treatmentGapDays,
  });
  const episodeRecords = uniq(episodes.flatMap((e) => e.records)) as Dated[];
  const treatment7d: Treatment7d = {
    ...judge(asOfDate, start60, episodes.length > 0, "treatment7d"),
    status: "REVIEW_NEEDED",
    autoConfirmed: false,
    hit: episodes.length > 0,
    count: episodes.length,
    items: episodeRecords.map(toItem),
    episodes,
  };

  const meds = medication30dFindings(usable, {
    asOfDate,
    months: 60,
    boundary,
    gapDays: options.medicationGapDays,
  });
  const medFindings = [
    ...meds.single,
    ...meds.accumulated,
    ...meds.sameDisease,
    ...meds.pharmacyVisits,
  ];
  const medRecords = uniq(medFindings.flatMap((f) => f.records)) as Dated[];
  const medication30d: Medication30d = {
    ...judge(asOfDate, start60, medFindings.length > 0, "medication30d"),
    status: "REVIEW_NEEDED",
    autoConfirmed: false,
    hit: medFindings.length > 0,
    count: medFindings.length,
    items: medRecords.map(toItem),
    ...meds,
  };

  const y5Records = uniq([
    ...inpatient60,
    ...surgery60,
    ...critical60,
    ...episodeRecords,
    ...medRecords,
  ]).sort((a, b) =>
    a.date < b.date ? -1 : a.date > b.date ? 1 : a.row - b.row,
  );
  const y5Confirmed =
    inpatient60.length + surgery60.length + critical60.length > 0;
  const y5Base = windowResult(60, y5Records);
  const y5 = {
    ...(y5Confirmed || !y5Records.length
      ? y5Base
      : // 7일·30일 합산으로만 걸린 경우는 '해당'으로 확정하지 않는다.
        {
          ...y5Base,
          ...judge(asOfDate, start60, true, "treatment7d", [
            ...treatment7d.dataLimitationReason,
            ...medication30d.dataLimitationReason,
          ]),
          reviewNote:
            "7일 치료·30일 투약 계산으로만 걸린 기록입니다. 실제로 계속 치료·복용했는지 본인에게 확인해 주세요.",
        }),
    categories: {
      inpatient: category(60, inpatient60),
      surgery: {
        ...category(60, surgery60),
        cesarean: hits(surgery60.filter(isCesarean)),
      },
      treatment7d,
      medication30d,
      critical: {
        ...category(60, critical60),
        diseases: matchesOf(critical60).map((m) => m.disease),
        matches: matchesOf(critical60),
      },
    },
  };

  // ── 간편고지 3종 ──────────────────────────────────────────────────
  const question = (
    label: string,
    months: number,
    pred: (r: Dated) => boolean,
  ): SimplifiedQuestion => ({
    ...windowResult(months, inWindow(months).filter(pred), ["POLICY_WORDING"]),
    label,
  });
  const simplifiedOf = (def: SimplifiedProductDef): SimplifiedResult => {
    const q3m = question(
      "3개월 이내 입원·수술·추가검사(재검사) 소견",
      3,
      (r) => isInpatient(r) || isSurgery(r) || isRecheck(r),
    );
    const qAdmission = question(
      `${def.admissionYears}년 이내 입원·수술`,
      def.admissionYears * 12,
      (r) => isInpatient(r) || isSurgery(r),
    );
    const qCritical = question(
      `${def.criticalYears}년 이내 10대 중대질병 진단·입원·수술`,
      def.criticalYears * 12,
      (r) => criticalOf(r).length > 0,
    );
    const rows: [string, string, SimplifiedQuestion][] = [
      ["3개월", "3개월", q3m],
      [`${def.admissionYears}년`, `${def.admissionYears}년`, qAdmission],
      [
        `${def.criticalYears}년중대질병`,
        `${def.criticalYears}년 중대질병`,
        qCritical,
      ],
    ];
    const ox = (q: SimplifiedQuestion) => (q.hit ? "O" : "X");
    return {
      ...def,
      questions: { q3m, qAdmission, qCritical },
      verdict: Object.fromEntries(rows.map(([key, , q]) => [key, ox(q)])),
      verdictDetail: rows.map(([key, , q]) => ({
        key,
        verdict: ox(q),
        status: q.status,
        badgeText: q.badgeText,
        needsManualCheck: q.needsManualCheck,
        dataLimitationReason: q.dataLimitationReason,
      })),
      verdictText: rows.map(([, text, q]) => `${text} ${ox(q)}`).join(" · "),
      policyWordingCheckRequired: true,
      policyWordingNote:
        "상품별 청약서 문항 확인 필요 — 3·2·5 / 3·5·5 / 3·10·5 는 숫자만으로 질문 범위를 확정할 수 없습니다. 보험사 청약서 문항과 대조해 주세요.",
      mappingAssumption: `3개월 이내 입원·수술·추가검사 소견, ${def.admissionYears}년 이내 입원·수술, ${def.criticalYears}년 이내 10대 중대질병으로 가정해 계산했습니다.`,
      needsDisclosure: q3m.hit || qAdmission.hit || qCritical.hit,
    };
  };
  const simplified = Object.fromEntries(
    SIMPLIFIED_PRODUCTS.map((def) => [def.id, simplifiedOf(def)]),
  ) as Record<SimplifiedProductId, SimplifiedResult>;

  // ── 경고 ──────────────────────────────────────────────────────────
  const boundaryOverlaps: BoundaryOverlap[] = [];
  const periods: [string, number][] = [
    ["m3", 3],
    ["y1", 12],
    ["y2", 24],
    ["y5", 60],
    ["y10", 120],
  ];
  for (const [period, months] of periods)
    for (const r of usable)
      if (spansWindowStart(r, asOfDate, months, boundary)) {
        const endDate = recordEndDate(r) ?? r.date;
        const text = `${r.date} ~ ${endDate} · ${r.institution} · 기간 시작일(${windowStart(asOfDate, months, boundary)})을 걸친 진료입니다. 직접 확인해 주세요.`;
        boundaryOverlaps.push({
          period,
          row: r.row,
          date: r.date,
          endDate,
          text,
        });
        warnings.push({ code: "BOUNDARY_OVERLAP", row: r.row, message: text });
      }

  const dateFrom = usable.reduce<string | null>(
    (min, r) => (min === null || r.date < min ? r.date : min),
    null,
  );
  const dateTo = usable.reduce<string | null>(
    (max, r) => (max === null || r.date > max ? r.date : max),
    null,
  );
  const start120 = windowStart(asOfDate, 120, boundary);
  if (dateFrom === null || dateFrom > start120)
    warnings.push({
      code: "RECORD_COVERAGE_SHORT",
      message: `10년 판정에 필요한 ${start120} 이후 자료가 모두 있지 않습니다. 심평원 자료는 5년까지만 조회되니 그 앞 기간은 본인에게 확인해 주세요.`,
    });
  const medical = usable.filter((r) => !r.pharmacy && !isMedication(r));
  if (medical.length && medical.every((r) => !r.kcd.length))
    warnings.push({
      code: "NO_KCD",
      message: "상병코드가 없어 10대 중대질병을 코드로 확인하지 못했습니다.",
    });
  for (const r of usable)
    if (criticalOf(r).some((m) => m.via === "name"))
      warnings.push({
        code: "CRITICAL_BY_NAME",
        row: r.row,
        message: `${r.row}번째 줄은 상병코드 없이 상병명 글자만으로 중대질병으로 보았습니다. 직접 확인해 주세요.`,
      });

  // ── 조회 범위 ─────────────────────────────────────────────────────
  const medicalStart = addMonths(asOfDate, -LOOKBACK_MONTHS);
  const claimDelayCutoff = addMonths(
    asOfDate,
    -HIRA_DATA_LIMITS.medical.claimDelayMonths,
  );
  const medicationStart = addMonths(
    asOfDate,
    -HIRA_DATA_LIMITS.medication.lookbackYears * 12,
  );
  const reasonCodes: LimitationCode[] = [
    "HIRA_LOOKBACK_LIMIT",
    "CLAIM_DELAY",
    "NON_COVERED_MISSING",
    "MEDICATION_1Y_LIMIT",
  ];
  const dataCoverage = {
    asOfDate,
    medical: {
      ...HIRA_DATA_LIMITS.medical,
      coverageStart: medicalStart,
      claimDelayCutoff,
    },
    medication: {
      ...HIRA_DATA_LIMITS.medication,
      coverageStart: medicationStart,
    },
    reasonCodes,
    needsManualCheck: true as const,
    summaryText: `진료자료는 ${medicalStart} 이후만 조회되고, ${claimDelayCutoff} 이후 진료는 청구가 늦어 빠져 있을 수 있습니다. 약 자료는 ${medicationStart} 이후 조제분만 나옵니다. 비급여·미청구 진료는 나오지 않습니다.`,
  };

  // ── 고객 확인 항목 ────────────────────────────────────────────────
  const period5 = `${start60} ~ ${asOfDate}`;
  const checkItems: CustomerCheckItem[] = [
    {
      id: "standard-disclaimer",
      severity: "info",
      category: "안내",
      title: "꼭 알려 드릴 내용",
      text: STANDARD_DISCLAIMER,
      dates: [],
      rows: [],
      fixed: true,
    },
  ];
  const addItem = (
    id: string,
    severity: CustomerCheckItem["severity"],
    categoryName: string,
    title: string,
    text: string,
    source: Judgement & Hits,
    itemLabel?: string,
  ) => {
    if (!source.hit) return;
    checkItems.push({
      id,
      severity,
      category: categoryName,
      title,
      text,
      dates: uniq(source.items.map((i) => i.date)),
      rows: uniq(source.items.map((i) => i.row)),
      status: source.status,
      needsManualCheck: source.needsManualCheck,
      ...(itemLabel
        ? {
            messageFields: { itemLabel, period: period5, count: source.count },
          }
        : {}),
    });
  };
  const y5c = y5.categories;
  addItem(
    "general-m3",
    "medium",
    "일반고지 3개월",
    "최근 3개월 이내 진찰·검사·투약",
    `최근 3개월(${m3.windowStart} 이후) 진료·투약 기록이 ${m3.count}건 있습니다. 어떤 진료였는지 본인에게 확인해 주세요.`,
    m3,
  );
  addItem(
    "general-y1-recheck",
    "medium",
    "일반고지 1년",
    "최근 1년 이내 추가검사(재검사) 소견",
    `최근 1년 안에 재검사·추가검사 글자가 있는 기록이 ${y1.count}건 있습니다. 실제로 그런 소견을 들었는지 본인에게 확인해 주세요.`,
    y1,
  );
  addItem(
    "general-y5-inpatient",
    "high",
    "일반고지 5년",
    "최근 5년 이내 입원",
    `최근 5년 안에 입원 기록이 ${y5c.inpatient.count}건 있습니다. 입원한 이유와 지금 상태를 본인에게 확인해 주세요.`,
    y5c.inpatient,
    "입원",
  );
  addItem(
    "general-y5-surgery",
    "high",
    "일반고지 5년",
    "최근 5년 이내 수술(제왕절개 포함)",
    `최근 5년 안에 수술 기록이 ${y5c.surgery.count}건 있습니다. 어떤 수술이었는지 본인에게 확인해 주세요.`,
    y5c.surgery,
    "수술",
  );
  addItem(
    "general-y5-treatment7d",
    "medium",
    "일반고지 5년",
    "최근 5년 이내 계속하여 7일 이상 치료",
    `같은 병으로 이어진 치료가 ${treatment7d.count}건 계산됩니다. 방문 기록을 이어 붙인 값이니, 실제로 계속 치료받았는지 본인에게 확인해 주세요.`,
    treatment7d,
  );
  addItem(
    "general-y5-medication30d",
    "medium",
    "일반고지 5년",
    "최근 5년 이내 계속하여 30일 이상 투약",
    `30일 이상 투약으로 볼 수 있는 기록이 ${medication30d.count}건 계산됩니다. 처방일수·조제 횟수로 셈한 값이니, 실제로 계속 복용했는지 본인에게 확인해 주세요.`,
    medication30d,
  );
  addItem(
    "general-y5-critical",
    "high",
    "일반고지 5년",
    "최근 5년 이내 10대 중대질병",
    `최근 5년 안에 10대 중대질병(${y5c.critical.diseases.join(", ")})으로 볼 수 있는 기록이 ${y5c.critical.count}건 있습니다. 진단·치료 내용을 본인에게 확인해 주세요.`,
    y5c.critical,
    "주요 질병",
  );
  if (boundaryOverlaps.length)
    checkItems.push({
      id: "boundary-overlap",
      severity: "medium",
      category: "기간 경계",
      title: "기간 시작일을 걸친 진료",
      text: `기간 시작일을 걸쳐 이어진 진료가 ${uniq(boundaryOverlaps.map((o) => o.row)).length}건 있습니다. 자동 정리에서 빠졌으니 직접 확인해 주세요.`,
      dates: uniq(boundaryOverlaps.map((o) => o.date)),
      rows: uniq(boundaryOverlaps.map((o) => o.row)),
      needsManualCheck: true,
    });
  checkItems.push({
    id: "data-coverage",
    severity: "info",
    category: "조회 범위",
    title: "조회자료에 없는 이력도 확인해 주세요",
    text: `${dataCoverage.summaryText} 조회자료에 없다고 '없음'으로 보지 말고 본인에게 확인해 주세요.`,
    dates: [],
    rows: [],
    needsManualCheck: true,
  });

  // ── 요약 ──────────────────────────────────────────────────────────
  const simplifiedHit = SIMPLIFIED_PRODUCTS.map((d) => d.id).filter(
    (id) => simplified[id].needsDisclosure,
  );
  const generalParts = [
    m3.hit ? "3개월" : "",
    y1.hit ? "1년" : "",
    y5.hit ? "5년" : "",
  ].filter(Boolean);
  const criticalDisease10y = category(
    120,
    inWindow(120).filter((r) => criticalOf(r).length > 0),
  );
  const allJudgements: Judgement[] = [
    m3,
    y1,
    y5,
    treatment7d,
    medication30d,
    criticalDisease10y,
    ...Object.values(simplified).flatMap((s) => Object.values(s.questions)),
  ];

  return {
    asOfDate,
    summary: {
      version: VERSION,
      totalRecords: records.length,
      usableRecords: usable.length,
      medicalRecords: usable.filter((r) => !isMedication(r)).length,
      medicationRecords: usable.filter(isMedication).length,
      invalidDateRecords: records.length - dated.length,
      futureRecords: future.length,
      dateFrom,
      dateTo,
      institutions: uniq(
        usable.map((r) => r.institution).filter(Boolean),
      ).sort(),
      kcdCodes: uniq(usable.flatMap((r) => r.kcd)).sort(),
      criticalDiseases: y5c.critical.diseases,
      generalHit: m3.hit || y1.hit || y5.hit,
      simplifiedHit,
      medication30dSingle: meds.single.length,
      medication30dChain: meds.accumulated.length,
      medication30dSameDisease: meds.sameDisease.length,
      medication30dPharmacyVisits: meds.pharmacyVisits.length,
      needsManualCheck: true,
      dataLimitations: uniq([
        ...reasonCodes,
        ...allJudgements.flatMap((j) => j.dataLimitationReason),
      ]),
      policyWordingCheckRequired: true,
      headline: [
        generalParts.length
          ? `일반고지 ${generalParts.join("·")} 해당`
          : `일반고지 ${BADGE.none}`,
        simplifiedHit.length
          ? `간편고지 ${simplifiedHit.join("·")} 해당`
          : `간편고지 ${BADGE.none}`,
      ].join(" / "),
    },
    general: { m3, y1, y5 },
    simplified,
    flags: {
      consult3m: flag(m3),
      medication3m: flag(category(3, med3)),
      recheck1y: flag(y1),
      hospitalization5y: flag(y5c.inpatient),
      surgery5y: flag(y5c.surgery),
      cesarean5y: flag(category(60, surgery60.filter(isCesarean))),
      treatment7d5y: flag(treatment7d),
      medication30d5y: {
        ...flag(medication30d),
        single: meds.single.length > 0,
        accumulated: meds.accumulated.length > 0,
        sameDisease: meds.sameDisease.length > 0,
        pharmacyVisits: meds.pharmacyVisits.length > 0,
      },
      criticalDisease5y: flag(y5c.critical),
      criticalDisease10y: flag(criticalDisease10y),
    },
    customerCheckItems: checkItems,
    warnings,
    boundaryOverlaps,
    dataCoverage,
    standardDisclaimer: STANDARD_DISCLAIMER,
    meta: isResult(parsed) ? parsed.meta : null,
  };
}

/** 파싱과 판정을 한 번에. */
export function analyze(
  input: HiraInput,
  options: AnalyzeOptions = {},
): { parse: ParseResult; result: DisclosureResult } {
  const parse = parseHiraRecords(input, options);
  return { parse, result: evaluateDisclosure(parse, options) };
}
