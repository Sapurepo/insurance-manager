// 고지의무(보험 알릴의무) 판정 엔진 — 심평원 조회자료를 기간별로 정리한다.
// 순수 함수만 있다(네트워크·저장소·파일 접근 없음). 결과는 참고자료이며 고지 여부를 확정하지 않는다.
export { parseHiraRecords, parseDate } from "./parse";
export { tableFromPdf } from "./pdfTable";
export type { PdfPage, PdfTable, PdfTextItem } from "./pdfTable";
export { evaluateDisclosure, analyze } from "./evaluate";
export { matchCriticalDiseases, normalizeKcd } from "./kcd";
export {
  buildConfirmMessage,
  buildConfirmMessages,
  buildConfirmMessageFromResult,
  MESSAGE_TEMPLATES,
  MESSAGE_RULES,
} from "./messages";
export {
  STANDARD_DISCLAIMER,
  CRITICAL_DISEASE_KCD_PREFIXES,
  FORMAT_HEADER_ALIASES,
  HIRA_DATA_LIMITS,
  SIMPLIFIED_PRODUCTS,
  VERSION,
} from "./constants";
/** 기간·7일 치료·30일 투약 계산과 레코드 분류(상품 매칭 모듈용). */
export * as engine from "./engine";
export type { TreatmentOptions, MedicationOptions } from "./engine";
export type * from "./types";
