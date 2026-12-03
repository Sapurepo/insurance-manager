import { FORMAT_HEADER_ALIASES, PII_HEADER_KEYWORDS } from "./constants";
import { normalizeKcd } from "./kcd";
import type {
  FieldName,
  HiraInput,
  HiraRecord,
  ParseMeta,
  ParseOptions,
  ParseResult,
  Warning,
} from "./types";

type Cell = unknown;
type Table = { headers: string[]; rows: readonly (readonly Cell[])[] };

const normHeader = (h: string) =>
  h.toLowerCase().replace(/[\s·ㆍ.&/()[\]_-]/g, "");

// 객체 배열 입력은 영문 필드 이름도 받는다.
const ENGLISH_KEYS: Record<string, FieldName> = {
  diseases: "disease",
  drugs: "drug",
  ingredients: "ingredient",
};
const HEADER_TO_FIELD = new Map<string, FieldName>();
for (const [field, aliases] of Object.entries(FORMAT_HEADER_ALIASES)) {
  HEADER_TO_FIELD.set(normHeader(field), field as FieldName);
  for (const alias of aliases)
    HEADER_TO_FIELD.set(normHeader(alias), field as FieldName);
}
for (const [key, field] of Object.entries(ENGLISH_KEYS))
  HEADER_TO_FIELD.set(key, field);

const fieldOf = (header: string) => HEADER_TO_FIELD.get(normHeader(header));
const isPiiHeader = (header: string) => {
  const h = normHeader(header);
  return PII_HEADER_KEYWORDS.some((k) => h.includes(k));
};

/** `2024.02.29` `2024/2/9` `20240229` `2024년 2월 9일` → YYYY-MM-DD. 달력에 없는 날은 null. */
export function parseDate(value: unknown): string | null {
  if (value instanceof Date)
    return Number.isNaN(value.getTime())
      ? null
      : new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(
          value,
        );
  if (typeof value !== "string" && typeof value !== "number") return null;
  const s = String(value).trim();
  const m =
    /^(\d{4})\s*[-./년]\s*(\d{1,2})\s*[-./월]\s*(\d{1,2})(?!\d)/.exec(s) ??
    /^(\d{4})(\d{2})(\d{2})(?!\d)/.exec(s);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d || y < 1900)
    return null;
  return date.toISOString().slice(0, 10);
}

const cellText = (v: Cell): string =>
  Array.isArray(v)
    ? v.map(cellText).filter(Boolean).join(", ")
    : typeof v === "string" || typeof v === "number"
      ? String(v).trim()
      : "";

const EMPTY_WORDS = new Set(["", "-", "$", "해당없음", "없음"]);
const splitList = (s: string) =>
  s
    .split(/[,;\n]/)
    .map((x) => x.trim())
    .filter((x) => !EMPTY_WORDS.has(x));

function parseDays(s: string): number | null {
  const m = /\d+/.exec(s.replace(/,/g, ""));
  if (!m) return null;
  const n = Number(m[0]);
  return n >= 0 && n <= 3650 ? n : null;
}

const uniq = <T>(xs: T[]) => [...new Set(xs)];

// ── 글자 → 표 ────────────────────────────────────────────────────────

function splitDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === "") {
      cell = "";
      quoted = true;
    } else if (ch === delimiter) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell.trim());
      rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell.trim());
  rows.push(row);
  return rows.filter((r) => r.some((c) => c !== ""));
}

function detectDelimiter(text: string): string | null {
  const lines = text
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .slice(0, 20);
  let best: string | null = null;
  let bestScore = 0;
  for (const d of ["\t", ",", ";", "|"]) {
    const score = lines.filter((l) => l.includes(d)).length;
    if (score > bestScore) [best, bestScore] = [d, score];
  }
  return bestScore >= Math.max(1, lines.length / 2) ? best : null;
}

// ── 머리글 없는 표: 값 모양으로 열 추정 ──────────────────────────────

const SHAPES: readonly [FieldName, (v: string) => boolean][] = [
  ["visitType", (v) => /^(입원|외래|약국|재원|응급|통원)$/.test(v)],
  [
    "kcd",
    (v) => v.split(/[\s,;/]+/).every((t) => t === "$" || !!normalizeKcd(t)),
  ],
  ["days", (v) => /^\d{1,3}일?$/.test(v)],
  [
    "institution",
    (v) => /병원|의원|약국|센터|클리닉|보건소|치과/.test(v) && v.length <= 40,
  ],
];

function guessColumns(rows: readonly (readonly Cell[])[]) {
  const width = Math.max(0, ...rows.map((r) => r.length));
  const fields: (FieldName | undefined)[] = [];
  const used = new Set<FieldName>();
  for (let c = 0; c < width; c++) {
    const values = rows.map((r) => cellText(r[c])).filter(Boolean);
    const ratio = (pred: (v: string) => boolean) =>
      values.length ? values.filter(pred).length / values.length : 0;
    let field: FieldName | undefined;
    if (ratio((v) => parseDate(v) !== null) >= 0.6)
      field = !used.has("date")
        ? "date"
        : !used.has("endDate")
          ? "endDate"
          : undefined;
    else
      field = SHAPES.find(
        ([f, pred]) => !used.has(f) && ratio(pred) >= 0.6,
      )?.[0];
    if (field) used.add(field);
    fields.push(field);
  }
  // 상병명·이름처럼 모양으로 알 수 없는 글자 열은 추정하지 않는다(개인정보가 섞일 수 있다).
  return fields;
}

// ── 표 → 레코드 ──────────────────────────────────────────────────────

const KCD_IN_PARENS = /\(\s*([A-Za-z]{1,2}\d{2}[.\dA-Za-z]{0,4})\s*\)/g;

function buildRecord(
  get: (field: FieldName) => string[],
  row: number,
): HiraRecord | null {
  const one = (f: FieldName) => get(f).find(Boolean) ?? "";
  const all = (f: FieldName) => get(f).filter(Boolean);

  const kcd: string[] = [];
  const diseases: string[] = [];
  for (const cell of all("kcd"))
    for (const token of cell.split(/[\s,;/|()]+/)) {
      const code = normalizeKcd(token);
      if (code) kcd.push(code.full);
    }
  for (const cell of all("disease")) {
    for (const m of cell.matchAll(KCD_IN_PARENS)) {
      const code = normalizeKcd(m[1] ?? "");
      if (code) kcd.push(code.full);
    }
    diseases.push(...splitList(cell.replace(KCD_IN_PARENS, "")));
  }

  const dateRaw = one("date");
  const pharmacyName = one("pharmacy");
  const institution = one("institution") || pharmacyName;
  const visitType = one("visitType");
  const rxType = one("rxType");
  const drugs = all("drug").flatMap(splitList);
  const ingredients = all("ingredient").flatMap(splitList);
  const surgeryName = EMPTY_WORDS.has(one("surgeryName"))
    ? ""
    : one("surgeryName");
  const memo = all("memo").join(" ");
  const detail = all("detail").join(" ");

  const hasContent =
    dateRaw ||
    institution ||
    visitType ||
    kcd.length ||
    diseases.length ||
    drugs.length ||
    ingredients.length ||
    surgeryName ||
    memo ||
    detail;
  if (!hasContent) return null;

  const generic = parseDays(one("days"));
  const visitDays = parseDays(one("visitDays"));
  let medicationDays = parseDays(one("medicationDays"));
  const inpatient = /입원|재원/.test(visitType);
  const pharmacy =
    !!pharmacyName ||
    /약국/.test(institution) ||
    /약국|조제/.test(`${visitType} ${rxType}`);
  const medicationLike =
    pharmacy ||
    drugs.length > 0 ||
    ingredients.length > 0 ||
    medicationDays !== null ||
    /투약|처방|조제/.test(`${visitType} ${rxType}`);
  // `일수` 한 칸만 있는 표: 약 줄이면 투약일수, 아니면 입원·진료 일수.
  let stayDays = generic;
  if (medicationLike && !inpatient && medicationDays === null) {
    medicationDays = generic;
    stayDays = null;
  }
  // 기본진료의 내원일수는 입원 줄에서만 입원 일수로 쓴다.
  if (stayDays === null && inpatient) stayDays = visitDays;

  return {
    row,
    date: parseDate(dateRaw),
    endDate: parseDate(one("endDate")),
    institution,
    visitType,
    category: medicationLike ? "medication" : "medical",
    pharmacy,
    kcd: uniq(kcd),
    diseases: uniq(diseases),
    drugs: uniq(drugs),
    ingredients: uniq(ingredients),
    days: medicationDays ?? stayDays,
    medicationDays,
    visitDays,
    surgeryName,
    memo,
    detail,
  };
}

function fromTable(
  table: Table,
  fields: (FieldName | undefined)[] | null,
  meta: ParseMeta,
  warnings: Warning[],
  dedupe: boolean,
): HiraRecord[] {
  // 개인식별 열은 여기서 번호만 빼 두고, 그 칸의 값은 끝까지 읽지 않는다.
  const columns: { index: number; field: FieldName }[] = [];
  table.headers.forEach((header, index) => {
    if (fields) {
      const field = fields[index];
      if (field) {
        columns.push({ index, field });
        meta.mappedHeaders[header] = field;
      }
      return;
    }
    if (isPiiHeader(header)) meta.droppedColumns.push(header);
    else {
      const field = fieldOf(header);
      if (field) {
        columns.push({ index, field });
        meta.mappedHeaders[header] = field;
      } else if (header) meta.unmappedHeaders.push(header);
    }
  });
  if (meta.droppedColumns.length)
    warnings.push({
      code: "PII_COLUMNS_DROPPED",
      message: `개인식별 열 ${meta.droppedColumns.length}개(${meta.droppedColumns.join(", ")})는 읽지 않고 버렸습니다.`,
    });
  if (!columns.some((c) => c.field === "date"))
    warnings.push({
      code: "ADAPTER_MISSING_FIELD",
      message: "날짜 열을 찾지 못했습니다. 머리글을 확인해 주세요.",
    });

  const headerLine = table.headers.join("\u0001");
  const records: HiraRecord[] = [];
  const seen = new Set<string>();
  let row = 0;
  for (const cells of table.rows) {
    // 쪽이 넘어가며 되풀이된 머리글 줄
    if (!fields && cells.map(cellText).join("\u0001") === headerLine) continue;
    const record = buildRecord(
      (field) =>
        columns
          .filter((c) => c.field === field)
          .map((c) => cellText(cells[c.index])),
      row + 1,
    );
    if (!record) continue;
    row++;
    if (dedupe) {
      const key = JSON.stringify({ ...record, row: 0 });
      if (seen.has(key)) {
        meta.duplicateRows++;
        continue;
      }
      seen.add(key);
    }
    if (!record.date)
      warnings.push({
        code: "BAD_DATE",
        row: record.row,
        message: `${record.row}번째 줄의 날짜를 읽지 못해 판정에서 뺐습니다.`,
      });
    records.push(record);
  }
  meta.totalRows = row;
  if (meta.duplicateRows)
    warnings.push({
      code: "DUPLICATE_ROWS",
      message: `완전히 같은 줄 ${meta.duplicateRows}개는 한 번만 셌습니다.`,
    });
  if (!records.some((r) => r.date))
    warnings.push({
      code: "NO_VALID_ROWS",
      message: "읽을 수 있는 줄이 없습니다.",
    });
  return records;
}

function fromRows(
  rows: string[][],
  meta: ParseMeta,
  warnings: Warning[],
  dedupe: boolean,
): HiraRecord[] {
  const skipTitles = (count: number) => {
    meta.titleRowsSkipped = count;
    if (count)
      warnings.push({
        code: "TITLE_ROWS_SKIPPED",
        message: `표 위쪽 제목 줄 ${count}개를 건너뛰었습니다.`,
      });
  };
  const headerIndex = rows
    .slice(0, 30)
    .findIndex(
      (r) => r.filter((c) => c && (fieldOf(c) || isPiiHeader(c))).length >= 2,
    );
  if (headerIndex >= 0) {
    skipTitles(headerIndex);
    meta.headers = rows[headerIndex] ?? [];
    return fromTable(
      { headers: meta.headers, rows: rows.slice(headerIndex + 1) },
      null,
      meta,
      warnings,
      dedupe,
    );
  }

  const firstData = rows.findIndex((r) => r.some((c) => parseDate(c)));
  if (firstData < 0) {
    meta.format = "unknown";
    warnings.push(
      {
        code: "UNKNOWN_FORMAT",
        message:
          "표 형식을 알아보지 못했습니다. 머리글과 날짜가 있는지 확인해 주세요.",
      },
      { code: "NO_VALID_ROWS", message: "읽을 수 있는 줄이 없습니다." },
    );
    return [];
  }
  skipTitles(firstData);
  meta.adapter = "headerless";
  warnings.push({
    code: "MISSING_HEADER",
    message:
      "머리글이 없어 값의 모양으로 열을 추정했습니다. 결과를 직접 확인해 주세요.",
  });
  const data = rows.slice(firstData);
  const fields = guessColumns(data);
  return fromTable(
    { headers: fields.map((_, i) => `열${i + 1}`), rows: data },
    fields,
    meta,
    warnings,
    dedupe,
  );
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function objectsToTable(objects: readonly unknown[]): Table {
  const headers = uniq(objects.filter(isObject).flatMap((o) => Object.keys(o)));
  // 개인식별 키의 값은 표로 옮기지도 않는다.
  const readable = headers.map((h) => !isPiiHeader(h));
  return {
    headers,
    rows: objects
      .filter(isObject)
      .map((o) => headers.map((h, i) => (readable[i] ? o[h] : undefined))),
  };
}

/**
 * 심평원 진료·투약 표를 레코드로. 입력은 CSV·TSV·붙여넣은 글자, 객체 배열, `{ headers, rows }`.
 * 개인식별 열(환자명·주민등록번호 등)은 값을 읽지 않고 열 이름만 `meta.droppedColumns` 에 남긴다.
 */
export function parseHiraRecords(
  input: HiraInput,
  options: ParseOptions = {},
): ParseResult {
  const warnings: Warning[] = [];
  const meta: ParseMeta = {
    format: "empty",
    delimiter: null,
    adapter: "generic",
    headers: [],
    mappedHeaders: {},
    droppedColumns: [],
    unmappedHeaders: [],
    totalRows: 0,
    titleRowsSkipped: 0,
    duplicateRows: 0,
  };
  const dedupe = options.dedupe !== false;
  const done = (records: HiraRecord[]): ParseResult => ({
    records,
    warnings,
    meta,
  });
  const empty = () => {
    warnings.push({
      code: "EMPTY_INPUT",
      message: "심평원에서 내려받은 표를 붙여넣어 주세요.",
    });
    return done([]);
  };
  const raw: unknown = input;

  if (raw === null || raw === undefined) return empty();

  if (typeof raw === "string") {
    const text = raw.replace(/^﻿/, "");
    if (!text.trim()) return empty();
    if (/^\s*[[{]/.test(text)) {
      try {
        return parseHiraRecords(JSON.parse(text) as HiraInput, options);
      } catch {
        // JSON 이 아니면 표로 읽는다.
      }
    }
    const delimiter = options.delimiter ?? detectDelimiter(text);
    meta.delimiter = delimiter;
    let rows: string[][];
    if (delimiter) {
      meta.format = delimiter === "\t" ? "tsv" : "csv";
      rows = splitDelimited(text, delimiter);
    } else {
      meta.format = "text";
      rows = text
        .split(/\r?\n/)
        .map((l) => l.trim().split(/\s{2,}/))
        .filter((r) => r.some(Boolean));
      if (rows.some((r) => r.length > 1))
        warnings.push({
          code: "WHITESPACE_GUESS",
          message: "구분자가 없어 공백 2칸 이상을 칸 경계로 추정했습니다.",
        });
    }
    return done(fromRows(rows, meta, warnings, dedupe));
  }

  if (Array.isArray(raw)) {
    if (!raw.length) return empty();
    meta.format = "objects";
    const table = objectsToTable(raw);
    meta.headers = table.headers;
    return done(fromTable(table, null, meta, warnings, dedupe));
  }

  if (isObject(raw)) {
    const rows = raw.rows ?? raw.records;
    if (Array.isArray(rows) && Array.isArray(raw.headers)) {
      meta.format = "table";
      meta.headers = raw.headers.map(cellText);
      if (!rows.length) return empty();
      return done(
        fromTable(
          {
            headers: meta.headers,
            rows: rows.filter((r): r is unknown[] => Array.isArray(r)),
          },
          null,
          meta,
          warnings,
          dedupe,
        ),
      );
    }
    if (Array.isArray(rows)) return parseHiraRecords(rows, options);
  }

  meta.format = "unknown";
  warnings.push({
    code: "UNSUPPORTED_INPUT",
    message:
      "지원하지 않는 입력 형식입니다. 표 글자나 객체 배열을 넣어 주세요.",
  });
  return done([]);
}
