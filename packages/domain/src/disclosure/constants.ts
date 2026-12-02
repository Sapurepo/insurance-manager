import type {
  CriticalDiseaseDef,
  FieldName,
  LimitationCode,
  SimplifiedProductDef,
} from "./types";

export const VERSION = "0.3.0";

/** 고정 면책 문구 — 화면·PDF·카톡 어디에서도 빼거나 줄이지 않는다. */
export const STANDARD_DISCLAIMER =
  "심평원 조회자료는 참고용이며 고지대상·가입 가능 여부를 확정하지 않습니다. 피보험자 본인은 청약서 질문에 따라 조회자료에 없는 이력까지 확인해 사실대로 답변·정정해 주세요. 자동정리 결과나 설계사에게 구두로 알린 내용은 청약서 고지를 대신하지 않습니다. 불명확하면 보험사에 확인하세요.";

/** 표준 필드 ← 받아들이는 머리글. 비교는 공백·기호(`· & / ( )`)를 뺀 글자로 한다. */
export const FORMAT_HEADER_ALIASES: Record<FieldName, readonly string[]> = {
  date: [
    "진료개시일",
    "진료시작일",
    "진료일자",
    "진료일",
    "방문일",
    "내원일",
    "수진일",
    "요양개시일",
    "조제일자",
    "처방일자",
    "날짜",
  ],
  endDate: ["진료종료일", "퇴원일", "입원종료일", "종료일"],
  institution: [
    "병의원명",
    "요양기관명",
    "의료기관명",
    "병원명",
    "기관명",
    "병·의원(약국)",
    "병·의원&약국",
  ],
  pharmacy: ["약국명", "조제기관명", "수령약국", "교부기관"],
  visitType: [
    "진료형태",
    "진료구분",
    "입원/외래",
    "입퇴원구분",
    "수진구분",
    "구분",
  ],
  kcd: [
    "상병코드",
    "주상병코드",
    "부상병코드",
    "상병기호",
    "KCD",
    "질병코드",
    "진단코드",
  ],
  // `진단과`(내과·외과)는 병명이 아니므로 여기 없다.
  disease: ["상병명", "주상병명", "부상병명", "질병명", "진단명", "병명"],
  medicationDays: ["투약일수", "처방일수", "복약일수", "총투약일수"],
  days: ["진료일수", "재원일수", "일수"],
  visitDays: ["내원일수"],
  drug: ["약품명", "제품명", "약명", "의약품명"],
  ingredient: ["성분명", "성분", "주성분", "일반명"],
  surgeryName: ["수술명", "수술내용", "시술명"],
  memo: ["비고", "메모", "참고", "특이사항"],
  detail: ["진료내역"],
  rxType: ["처방/조제"],
  dosePerTime: ["1회 투약량"],
  timesPerDay: ["1일 투여횟수"],
};

/** 이 글자가 든 머리글의 열은 값을 읽지 않고 버린다. */
export const PII_HEADER_KEYWORDS = [
  "환자명",
  "수진자명",
  "수진자",
  "성명",
  "이름",
  "주민등록번호",
  "주민번호",
  "생년월일",
  "연락처",
  "전화번호",
  "휴대폰",
  "핸드폰",
  "주소",
  "이메일",
  "email",
  "카드번호",
  "계좌번호",
] as const;

export const HIRA_DATA_LIMITS = {
  medical: {
    label: "내 진료정보 열람",
    lookbackYears: 5,
    claimDelayMonths: 3,
    notes: [
      "본인 인증 후 최대 5년까지만 조회됩니다.",
      "최근 약 3개월 진료는 청구가 늦어 빠져 있을 수 있습니다.",
      "비급여·미청구 진료는 나오지 않습니다.",
    ],
  },
  medication: {
    label: "내가 먹는 약! 한눈에",
    lookbackYears: 1,
    notes: [
      "최근 1년 안에 조제한 약만 나옵니다.",
      "처방만 받고 조제하지 않은 약, 1년보다 앞선 투약은 나오지 않습니다.",
    ],
  },
} as const;

export const LIMITATION_TEXT: Record<LimitationCode, string> = {
  HIRA_LOOKBACK_LIMIT: "심평원 진료자료는 최근 5년까지만 조회됩니다.",
  CLAIM_DELAY: "최근 약 3개월 진료는 청구가 늦어 빠져 있을 수 있습니다.",
  NON_COVERED_MISSING: "비급여·미청구 진료는 조회자료에 나오지 않습니다.",
  MEDICATION_1Y_LIMIT: "약 조회자료는 최근 1년 조제분까지만 나옵니다.",
  TREATMENT_7D_REVIEW:
    "7일 이상 치료는 방문 기록을 이어 붙여 계산한 값이라, 실제로 계속 치료받았는지는 본인 확인이 필요합니다.",
  MEDICATION_30D_REVIEW:
    "30일 이상 투약은 처방일수·조제 횟수로 계산한 값이라, 실제로 계속 복용했는지는 본인 확인이 필요합니다.",
  POLICY_WORDING: "상품마다 청약서 문항이 달라 실제 문항과 대조해야 합니다.",
};

export const BADGE = {
  hit: "해당",
  hitPartial: "해당 · 5년까지만 확인",
  none: "조회자료 없음 · 확인 필요",
  out: "조회 범위 밖 · 확인 필요",
  review: "확인 필요 · 경계",
} as const;

export const SIMPLIFIED_PRODUCTS: readonly SimplifiedProductDef[] = [
  { id: "3-2-5", label: "간편고지 3·2·5", admissionYears: 2, criticalYears: 5 },
  { id: "3-5-5", label: "간편고지 3·5·5", admissionYears: 5, criticalYears: 5 },
  {
    id: "3-10-5",
    label: "간편고지 3·10·5",
    admissionYears: 10,
    criticalYears: 5,
  },
];

/** 10대 중대질병 KCD 범위. 정본 매핑표가 오면 이 표만 바꾼다. */
export const CRITICAL_DISEASE_KCD_PREFIXES: readonly CriticalDiseaseDef[] = [
  {
    id: "cancer",
    name: "암",
    // D00–D09(제자리암)는 포함, D10–D36(양성)은 제외
    ranges: [
      ["C00", "C97"],
      ["D00", "D09"],
    ],
    optional: false,
    keywords: ["암", "악성신생물", "악성 신생물", "육종", "림프종"],
  },
  {
    id: "leukemia",
    name: "백혈병",
    ranges: [["C90", "C95"]],
    optional: false,
    keywords: ["백혈병"],
  },
  {
    id: "stroke",
    name: "뇌졸중·뇌출혈·뇌경색",
    ranges: [["I60", "I69"]],
    optional: false,
    keywords: ["뇌졸중", "뇌출혈", "뇌경색", "지주막하출혈", "거미막하출혈"],
  },
  {
    id: "mi",
    name: "급성심근경색",
    ranges: [["I21", "I22"]],
    optional: false,
    keywords: ["심근경색"],
  },
  {
    id: "angina",
    name: "협심증",
    ranges: [["I20", "I20"]],
    optional: false,
    keywords: ["협심증"],
  },
  {
    id: "valve",
    name: "심장판막증",
    ranges: [
      ["I05", "I09"],
      ["I34", "I37"],
    ],
    optional: false,
    keywords: ["판막"],
  },
  {
    id: "cirrhosis",
    name: "간경화증",
    // K74.0(간섬유증)은 제외
    ranges: [
      ["K70.3", "K70.3"],
      ["K74.3", "K74.6"],
    ],
    optional: false,
    keywords: ["간경화", "간경변"],
  },
  {
    id: "hypertension",
    name: "고혈압",
    ranges: [["I10", "I15"]],
    optional: true,
    keywords: ["고혈압"],
  },
  {
    id: "diabetes",
    name: "당뇨병",
    ranges: [["E10", "E14"]],
    optional: true,
    keywords: ["당뇨"],
  },
  {
    id: "hiv",
    name: "에이즈(HIV)",
    ranges: [
      ["B20", "B24"],
      ["Z21", "Z21"],
    ],
    optional: true,
    keywords: ["에이즈", "HIV", "후천성면역결핍", "인체면역결핍"],
  },
];

export const RECHECK_KEYWORDS = [
  "재검사",
  "재검",
  "추가검사",
  "정밀검사",
  "추적검사",
  "추적관찰",
  "재촬영",
  "조직검사",
] as const;
export const SURGERY_KEYWORDS = [
  "수술",
  "시술",
  "절제",
  "적출",
  "제왕절개",
] as const;
