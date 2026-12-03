// 고지의무 판정 엔진의 타입. 날짜는 모두 YYYY-MM-DD 문자열.

export type Boundary = "inclusive" | "exclusive";
export type RecordCategory = "medical" | "medication";

/** 심평원 표의 한 줄. 개인식별 정보는 담지 않는다. */
export type HiraRecord = {
  /** 자료 줄 번호(머리글 다음 줄이 1) */
  row: number;
  /** 진료·조제 시작일. 못 읽으면 null(판정에서 제외) */
  date: string | null;
  endDate: string | null;
  institution: string;
  visitType: string;
  category: RecordCategory;
  /** 약국 조제 줄인지 */
  pharmacy: boolean;
  /** 정규화한 상병코드(예: I10.9) */
  kcd: string[];
  diseases: string[];
  drugs: string[];
  ingredients: string[];
  /** 표시용 일수 — 투약일수가 있으면 그 값, 없으면 입원·진료 일수 */
  days: number | null;
  /** 투약일수(처방조제 자료). 기본진료의 내원일수는 여기 넣지 않는다 */
  medicationDays: number | null;
  /** 내원일수(기본진료) */
  visitDays: number | null;
  surgeryName: string;
  memo: string;
  /** 진료내역(세부진료) */
  detail: string;
};

export type WarningCode =
  | "EMPTY_INPUT"
  | "UNSUPPORTED_INPUT"
  | "BAD_DATE"
  | "DUPLICATE_ROWS"
  | "NO_VALID_ROWS"
  | "MISSING_HEADER"
  | "WHITESPACE_GUESS"
  | "TITLE_ROWS_SKIPPED"
  | "PII_COLUMNS_DROPPED"
  | "UNKNOWN_FORMAT"
  | "ADAPTER_MISSING_FIELD"
  | "BAD_AS_OF_DATE"
  | "FUTURE_DATE"
  | "BOUNDARY_OVERLAP"
  | "RECORD_COVERAGE_SHORT"
  | "NO_KCD"
  | "CRITICAL_BY_NAME";

export type Warning = { code: WarningCode; row?: number; message: string };

export type FieldName =
  | "date"
  | "endDate"
  | "institution"
  | "pharmacy"
  | "visitType"
  | "kcd"
  | "disease"
  | "days"
  | "medicationDays"
  | "visitDays"
  | "drug"
  | "ingredient"
  | "surgeryName"
  | "memo"
  | "detail"
  | "rxType"
  | "dosePerTime"
  | "timesPerDay";

export type ParseMeta = {
  format: "csv" | "tsv" | "text" | "objects" | "table" | "empty" | "unknown";
  delimiter: string | null;
  adapter: "generic" | "headerless";
  headers: string[];
  mappedHeaders: Record<string, FieldName>;
  /** 개인식별 열 — 이름만 남기고 값은 읽지 않는다 */
  droppedColumns: string[];
  unmappedHeaders: string[];
  totalRows: number;
  titleRowsSkipped: number;
  duplicateRows: number;
};

export type ParseResult = {
  records: HiraRecord[];
  warnings: Warning[];
  meta: ParseMeta;
};

export type TableInput = {
  headers: readonly string[];
  rows: readonly (readonly unknown[])[];
};
export type HiraInput =
  | string
  | readonly Record<string, unknown>[]
  | TableInput
  | { rows: readonly Record<string, unknown>[] }
  | { records: readonly Record<string, unknown>[] }
  | null
  | undefined;

export type ParseOptions = {
  /** `,` `\t` `;` `|` 강제 지정 */
  delimiter?: string;
  /** 완전히 같은 행은 한 번만(기본 true) */
  dedupe?: boolean;
};

export type EvaluateOptions = {
  /** 기준일. 없으면 오늘(KST). 못 읽으면 오늘 + BAD_AS_OF_DATE */
  asOfDate?: string | Date;
  boundary?: Boundary;
  treatmentGapDays?: number;
  medicationGapDays?: number;
  includeOptionalDiseases?: boolean;
};

export type AnalyzeOptions = ParseOptions & EvaluateOptions;

// ── KCD ──────────────────────────────────────────────────────────────

export type NormalizedKcd = {
  raw: string;
  /** C18.9 */
  full: string;
  /** C18 */
  base: string;
  /** 범위 비교용 C18.90 */
  key: string;
  sub: string;
};

export type CriticalDiseaseDef = {
  id: string;
  name: string;
  /** [시작, 끝] — 'C00'~'C97', 'K74.3'~'K74.6' */
  ranges: readonly (readonly [string, string])[];
  /** 상품별 선택 항목(고혈압·당뇨병·에이즈) */
  optional: boolean;
  /** 코드가 없을 때 상병명으로 보는 글자 */
  keywords: readonly string[];
};

export type CriticalMatch = {
  id: string;
  disease: string;
  via: "code" | "name";
  code?: string;
  name?: string;
  optional: boolean;
};

// ── 엔진(기간·7일·30일) ──────────────────────────────────────────────

export type WindowOptions = {
  asOfDate: string;
  months: number;
  boundary?: Boundary;
};

export type TreatmentBasis = "prescription_days_sum" | "visit_span";
export type MedicationBasis =
  | "single_prescription_days"
  | "prescription_days_chain"
  | "same_disease_days_sum"
  | "pharmacy_visit_count";

export type TreatmentEpisode = {
  institution: string;
  /** 상병코드 앞 3자리, 없으면 상병명 */
  diseaseKey: string;
  label: string;
  startDate: string;
  endDate: string;
  /** 판정에 쓴 일수 */
  days: number;
  /** 모든 기록에 일수가 있을 때의 합(없으면 null) */
  sumDays: number | null;
  /** 첫 방문~마지막 방문(끝날 포함) */
  spanDays: number;
  basis: TreatmentBasis;
  visits: number;
  rows: number[];
  records: HiraRecord[];
};

export type MedicationFinding = {
  kind: "single" | "accumulated" | "sameDisease" | "pharmacyVisits";
  basis: MedicationBasis;
  /** 약(성분) 또는 상병 키 */
  key: string;
  label: string;
  /** 투약일수 합. 약국 조제 횟수 기준이면 null */
  totalDays: number | null;
  count: number;
  startDate: string;
  endDate: string;
  rows: number[];
  records: HiraRecord[];
};

export type MedicationFindings = {
  single: MedicationFinding[];
  accumulated: MedicationFinding[];
  sameDisease: MedicationFinding[];
  /** 투약일수 자료 없이 같은 병으로 약국 조제 3회 이상 */
  pharmacyVisits: MedicationFinding[];
};

// ── 판정 결과 ────────────────────────────────────────────────────────

export type DisclosureStatus =
  "HIT" | "NONE_IN_COVERAGE" | "OUT_OF_COVERAGE" | "REVIEW_NEEDED";

export type LimitationCode =
  | "HIRA_LOOKBACK_LIMIT"
  | "CLAIM_DELAY"
  | "NON_COVERED_MISSING"
  | "MEDICATION_1Y_LIMIT"
  | "TREATMENT_7D_REVIEW"
  | "MEDICATION_30D_REVIEW"
  | "POLICY_WORDING";

export type WindowCoverage = {
  medicalCoverageStart: string;
  claimDelayCutoff: string;
  beforeLookbackLimit: boolean;
  uncoveredFrom: string | null;
  uncoveredTo: string | null;
};

export type Judgement = {
  status: DisclosureStatus;
  hit: boolean;
  needsManualCheck: boolean;
  autoConfirmed: boolean;
  dataLimitationReason: LimitationCode[];
  dataLimitationText: string;
  reviewNote: string;
  badgeText: string;
  coverage: WindowCoverage;
};

export type DisclosureItem = {
  row: number;
  date: string;
  endDate: string | null;
  institution: string;
  category: RecordCategory;
  visitType: string;
  kcd: string[];
  diseases: string[];
  drugs: string[];
  days: number | null;
  cesarean: boolean;
  critical: string[];
  text: string;
};

export type Hits = { hit: boolean; count: number; items: DisclosureItem[] };

export type WindowResult = Judgement &
  Hits & { months: number; windowStart: string; windowEnd: string };

export type CategoryResult = Judgement & Hits;

export type GeneralM3 = WindowResult & {
  categories: Record<"진찰·검사" | "입원" | "수술" | "투약", number>;
  medication: Hits;
};
export type GeneralY1 = WindowResult & { note: string };
export type Treatment7d = CategoryResult & {
  status: "REVIEW_NEEDED";
  autoConfirmed: false;
  episodes: TreatmentEpisode[];
};
export type Medication30d = CategoryResult &
  MedicationFindings & { status: "REVIEW_NEEDED"; autoConfirmed: false };
export type GeneralY5 = WindowResult & {
  categories: {
    inpatient: CategoryResult;
    surgery: CategoryResult & { cesarean: Hits };
    treatment7d: Treatment7d;
    medication30d: Medication30d;
    critical: CategoryResult & {
      diseases: string[];
      matches: CriticalMatch[];
    };
  };
};

export type SimplifiedProductId = "3-2-5" | "3-5-5" | "3-10-5";
export type SimplifiedProductDef = {
  id: SimplifiedProductId;
  label: string;
  admissionYears: number;
  criticalYears: number;
};
export type SimplifiedQuestion = WindowResult & { label: string };
export type VerdictDetail = {
  key: string;
  verdict: "O" | "X";
  status: DisclosureStatus;
  badgeText: string;
  needsManualCheck: boolean;
  dataLimitationReason: LimitationCode[];
};
export type SimplifiedResult = SimplifiedProductDef & {
  questions: {
    q3m: SimplifiedQuestion;
    qAdmission: SimplifiedQuestion;
    qCritical: SimplifiedQuestion;
  };
  verdict: Record<string, "O" | "X">;
  verdictDetail: VerdictDetail[];
  verdictText: string;
  policyWordingCheckRequired: true;
  policyWordingNote: string;
  mappingAssumption: string;
  needsDisclosure: boolean;
};

export type Flag = Judgement & { count: number };
export type DisclosureFlags = {
  consult3m: Flag;
  medication3m: Flag;
  recheck1y: Flag;
  hospitalization5y: Flag;
  surgery5y: Flag;
  cesarean5y: Flag;
  treatment7d5y: Flag;
  medication30d5y: Flag & {
    single: boolean;
    accumulated: boolean;
    sameDisease: boolean;
    pharmacyVisits: boolean;
  };
  criticalDisease5y: Flag;
  criticalDisease10y: Flag;
};

export type MessageFields = {
  itemLabel: string;
  period: string;
  count: number;
};
export type CustomerCheckItem = {
  id: string;
  severity: "high" | "medium" | "info";
  category: string;
  title: string;
  text: string;
  dates: string[];
  rows: number[];
  status?: DisclosureStatus;
  needsManualCheck?: boolean;
  fixed?: boolean;
  messageFields?: MessageFields;
};

export type BoundaryOverlap = {
  period: string;
  row: number;
  date: string;
  endDate: string;
  text: string;
};

export type DataCoverage = {
  asOfDate: string;
  medical: {
    label: string;
    lookbackYears: number;
    coverageStart: string;
    claimDelayMonths: number;
    claimDelayCutoff: string;
    notes: readonly string[];
  };
  medication: {
    label: string;
    lookbackYears: number;
    coverageStart: string;
    notes: readonly string[];
  };
  reasonCodes: LimitationCode[];
  needsManualCheck: true;
  summaryText: string;
};

export type DisclosureSummary = {
  version: string;
  totalRecords: number;
  usableRecords: number;
  medicalRecords: number;
  medicationRecords: number;
  invalidDateRecords: number;
  futureRecords: number;
  dateFrom: string | null;
  dateTo: string | null;
  institutions: string[];
  kcdCodes: string[];
  criticalDiseases: string[];
  generalHit: boolean;
  simplifiedHit: SimplifiedProductId[];
  medication30dSingle: number;
  medication30dChain: number;
  medication30dSameDisease: number;
  medication30dPharmacyVisits: number;
  needsManualCheck: true;
  dataLimitations: LimitationCode[];
  policyWordingCheckRequired: true;
  headline: string;
};

export type DisclosureResult = {
  asOfDate: string;
  summary: DisclosureSummary;
  general: { m3: GeneralM3; y1: GeneralY1; y5: GeneralY5 };
  simplified: Record<SimplifiedProductId, SimplifiedResult>;
  flags: DisclosureFlags;
  customerCheckItems: CustomerCheckItem[];
  warnings: Warning[];
  boundaryOverlaps: BoundaryOverlap[];
  dataCoverage: DataCoverage;
  standardDisclaimer: string;
  meta: ParseMeta | null;
};

// ── 고객 확인 문안 ───────────────────────────────────────────────────

export type MessageTone = "polite" | "friendly" | "brief";
export type MessageWarningCode =
  | "MESSAGE_PLACEHOLDER_MISSING"
  | "MESSAGE_FORBIDDEN_PHRASE"
  | "MESSAGE_PII_IN_TEXT"
  | "MESSAGE_NO_ITEM";
export type MessageWarning = { code: MessageWarningCode; message: string };

export type ConfirmMessageFields = {
  tone?: MessageTone;
  customerName?: string;
  itemLabel?: string;
  period?: string;
  count?: number | string;
  plannerName?: string;
  /** 서명 칸 — 비면 템플릿 기본 서명 */
  signature?: string;
  /** 인사말 칸 — 비면 템플릿 기본 인사말 */
  greeting?: string;
};

export type MessageRules = {
  confirmOnly: true;
  forbiddenPhrases: readonly string[];
  followUpAfterDays: number;
  followUpMaxTimes: number;
  piiLevel: string;
  rules: readonly string[];
};

export type ConfirmMessage = {
  tone: MessageTone;
  label: string;
  text: string;
  placeholders: string[];
  missingPlaceholders: string[];
  signatureUsed: string;
  signatureDuplicated: boolean;
  greetingUsed: string;
  rules: MessageRules;
  warnings: MessageWarning[];
};

export type ConfirmMessages = Record<MessageTone, ConfirmMessage> & {
  selected: ConfirmMessage;
  defaultTone: MessageTone;
  rulesText: string;
};
