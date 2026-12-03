// 심평원 PDF 의 글자 조각(좌표 포함) → 표(머리글 + 행). pdf.js 같은 도구가 뽑은 조각을 받는 순수 함수다.
// 심평원 「내 진료정보 열람」 PDF 의 모양(인수인계 스펙 기준):
//  - 글자가 하나씩 따로 오고 띄어쓰기는 간격으로만 남는다
//  - 머리글이 2~3줄(위아래로 나뉜 낱말)이고 쪽마다 반복된다
//  - 칸 안 글자가 세로 가운데 정렬이라 긴 병명이 날짜 줄 위아래로 퍼진다
//  - 쪽마다 출력 시각·안내문·쪽 번호·기울어진 워터마크가 있다
// 좌표는 PDF 기준(y 가 위로 갈수록 큼)이다.

export interface PdfTextItem {
  /** 글자(들) */
  s: string;
  /** 왼쪽 x */
  x: number;
  /** 기준선 y (위쪽이 큰 값) */
  y: number;
  /** 폭 */
  w: number;
  /** 글자 높이 */
  h: number;
  /** 기울어진 글자(워터마크) */
  rotated?: boolean;
}

export interface PdfPage {
  items: PdfTextItem[];
}

export interface PdfTable {
  headers: string[];
  rows: string[][];
  /** 표를 찾은 쪽 수 */
  pages: number;
}

/** 머리글 줄인지 알아보는 낱말(공백을 뺀 줄 글자에 들어 있는지 본다). */
const HEADER_WORDS = [
  "순번",
  "진료시작일",
  "진료개시일",
  "병·의원",
  "병의원",
  "약국",
  "진단과",
  "입원",
  "외래",
  "주상병",
  "코드",
  "상병명",
  "내원일수",
  "진료내역",
  "처방",
  "조제",
  "약품명",
  "성분명",
  "투약량",
  "투여횟수",
  "투약일수",
];

/** 한 낱말 안의 글자 사이 간격 한도(글자 높이 대비). 실측: 글자 사이 0.1 이하, 띄어쓰기 0.3. */
const SAME_WORD_GAP = 0.25;
/** 머리글 한 칸 안의 낱말 사이(띄어쓰기)는 붙이고 칸 사이는 나누는 간격 한도. 실측: 띄어쓰기 0.3, 칸 사이 0.6 이상. */
const HEADER_WORD_GAP = 0.45;
/** 같은 줄로 보는 y 차이 한도(글자 높이 대비). */
const SAME_LINE = 0.3;
/**
 * 기준(날짜) 줄과 같은 높이로 보는 한도(글자 높이 대비). 실측: 홀수 줄 칸의 가운데 줄은 0.28 까지 어긋나고,
 * 짝수 줄 칸의 위아래 줄은 0.51 떨어져 있다.
 */
const ROW_MIDDLE = 0.4;
/** 행 사이 빈틈으로 보는 한도(글자 높이 대비). 실측: 칸 안 줄 간격 1.0, 행 사이 2.6 이상. */
const ROW_GAP = 1.5;
/** 머리글 묶음에서 줄 사이 거리 한도(머리글 글자 높이 대비). 표 제목은 이보다 멀다. */
const HEADER_LINE_GAP = 2;

const DATE = /^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/;
const NOISE = [
  /^\d{4}-\d{1,2}-\d{1,2}\d{1,2}:\d{2}(AM|PM)?$/i, // 출력 시각
  /^\d+\/\d+$/, // 쪽 번호
  /^[·※*]/, // 안내문
  /본자료는|열람금지|페이지/,
];

type Line = { y: number; h: number; items: PdfTextItem[] };
type Column = { label: string; start: number; end: number };

const compact = (line: Line) =>
  [...line.items]
    .sort((a, b) => a.x - b.x)
    .map((i) => i.s)
    .join("")
    .replace(/\s/g, "");

function toLines(items: PdfTextItem[]): Line[] {
  const lines: Line[] = [];
  for (const item of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.find(
      (l) => Math.abs(l.y - item.y) <= SAME_LINE * Math.max(l.h, item.h),
    );
    if (line) line.items.push(item);
    else lines.push({ y: item.y, h: item.h, items: [item] });
  }
  return lines;
}

/** 한 줄의 조각을 간격으로 낱말 덩어리로 묶는다. */
function segments(items: PdfTextItem[], gap = SAME_WORD_GAP) {
  const out: {
    text: string;
    start: number;
    end: number;
    y: number;
    items: PdfTextItem[];
  }[] = [];
  for (const item of [...items].sort((a, b) => a.x - b.x)) {
    const last = out.at(-1);
    if (last && item.x - last.end <= gap * item.h) {
      last.text += item.s;
      last.end = Math.max(last.end, item.x + item.w);
      last.items.push(item);
    } else {
      out.push({
        text: item.s,
        start: item.x,
        end: item.x + item.w,
        y: item.y,
        items: [item],
      });
    }
  }
  return out;
}

const headerScore = (text: string) =>
  HEADER_WORDS.filter((w) => text.includes(w)).length;

type Segment = ReturnType<typeof segments>[number];

/**
 * 좁은 칸의 머리글은 옆 칸과 간격 없이 붙어 온다("투여횟수투약일수"). 머리글 낱말 바로 뒤에 다른 머리글 낱말이
 * 이어지면 그 자리에서 나눈다. "병·의원&약국" 처럼 앞이 머리글 낱말로 끝나지 않으면 그대로 둔다.
 */
function splitJoinedHeader(seg: Segment): Segment[] {
  for (const word of HEADER_WORDS) {
    const at = seg.text.indexOf(word, 1);
    if (at < 1 || !HEADER_WORDS.some((w) => seg.text.slice(0, at).endsWith(w)))
      continue;
    // 글자 위치 → 조각 위치(조각 하나에 여러 글자가 들어 있을 수 있다)
    let chars = 0;
    const cut = seg.items.findIndex((i) => (chars += i.s.length) > at);
    if (cut < 1) continue;
    const part = (items: PdfTextItem[]): Segment => ({
      text: items.map((i) => i.s).join(""),
      start: items[0]!.x,
      end: items.at(-1)!.x + items.at(-1)!.w,
      y: seg.y,
      items,
    });
    return [
      part(seg.items.slice(0, cut)),
      ...splitJoinedHeader(part(seg.items.slice(cut))),
    ];
  }
  return [seg];
}

/** 머리글 묶음(2~3줄)을 찾아 칸을 만든다. x 범위가 겹치는 낱말끼리 한 칸으로 합친다. */
function findHeader(
  lines: Line[],
): { columns: Column[]; top: number; bottom: number } | null {
  // 머리글 낱말이 가장 많은 줄이 가운데 줄이다. 첫 줄을 고르면 표 제목("처방조제정보")에 걸린다.
  const scores = lines.map((l) =>
    /\d{4}[-./]\d{2}/.test(compact(l)) ? 0 : headerScore(compact(l)),
  );
  const best = Math.max(0, ...scores);
  const core = best >= 2 ? scores.indexOf(best) : -1;
  if (core < 0) return null;
  // 가운데 줄 위아래로 붙은 머리글 조각 줄(예: "입원/" 위, "외래" 아래)을 함께 묶는다.
  const block = [lines[core]!];
  for (const dir of [-1, 1]) {
    for (let i = core + dir; i >= 0 && i < lines.length; i += dir) {
      const line = lines[i]!;
      const near =
        Math.abs(line.y - block.at(dir === -1 ? 0 : -1)!.y) <=
        HEADER_LINE_GAP * lines[core]!.h;
      if (
        !near ||
        // 윗줄은 "1일"·"총"처럼 머리글 낱말이 아닌 조각일 수 있어 거리만 본다. 아랫줄은 자료 행과 구분해야 한다.
        (dir === 1 && headerScore(compact(line)) < 1) ||
        /\d{4}[-./]\d{1,2}[-./]\d{1,2}/.test(compact(line))
      )
        break;
      if (dir === -1) block.unshift(line);
      else block.push(line);
    }
  }
  const columns: (Column & {
    parts: { text: string; y: number; start: number }[];
  })[] = [];
  for (const line of block) {
    for (const seg of segments(line.items, HEADER_WORD_GAP).flatMap(
      splitJoinedHeader,
    )) {
      const hit = columns.find((c) => seg.start < c.end && seg.end > c.start);
      if (hit) {
        hit.start = Math.min(hit.start, seg.start);
        hit.end = Math.max(hit.end, seg.end);
        hit.parts.push(seg);
      } else {
        columns.push({
          label: "",
          start: seg.start,
          end: seg.end,
          parts: [seg],
        });
      }
    }
  }
  columns.sort((a, b) => a.start - b.start);
  for (const c of columns) {
    c.label = c.parts
      .sort((a, b) => b.y - a.y || a.start - b.start)
      .map((p) => p.text)
      .join("")
      .replace(/\s/g, "");
  }
  return {
    columns: columns.map(({ label, start, end }) => ({ label, start, end })),
    top: Math.max(...block.map((l) => l.y)),
    bottom: Math.min(...block.map((l) => l.y)),
  };
}

/**
 * 칸 사이 경계. 머리글 가운데와 다음 머리글 가운데 사이에서, 어느 줄의 글자도 지나가지 않는 가장 넓은 빈틈의 한가운데다.
 * 머리글 끝의 중간으로 잡으면 틀린다 — 약품명·성분명처럼 값이 머리글보다 훨씬 넓은 칸이 옆 칸으로 샌다.
 */
function boundaries(columns: Column[], items: PdfTextItem[]) {
  return columns.slice(0, -1).map((col, n) => {
    const next = columns[n + 1]!;
    const from = (col.start + col.end) / 2;
    const to = (next.start + next.end) / 2;
    // 구간을 글자 끝점으로 잘게 나눠, 지나가는 글자 수가 가장 적은 곳 중 가장 넓은 곳을 고른다.
    // "하나도 없는 곳"만 찾으면 안 된다 — 폭이 어긋난 글자 몇 개가 진짜 빈틈을 가린다.
    const spans = items
      .map((i) => [Math.max(i.x, from), Math.min(i.x + i.w, to)] as const)
      .filter(([a, b]) => a < b);
    const cuts = [...new Set([from, to, ...spans.flat()])].sort(
      (a, b) => a - b,
    );
    let best = { count: Infinity, width: 0, mid: (col.end + next.start) / 2 };
    let run = { count: -1, start: from };
    for (let k = 0; k < cuts.length - 1; k++) {
      const [a, b] = [cuts[k]!, cuts[k + 1]!];
      const count = spans.filter(([s, e]) => s < b && e > a).length;
      if (count !== run.count) run = { count, start: a };
      const width = b - run.start;
      if (count < best.count || (count === best.count && width > best.width))
        best = { count, width, mid: (run.start + b) / 2 };
    }
    return best.mid;
  });
}

const columnOf = (bounds: number[], center: number) => {
  const n = bounds.findIndex((b) => center < b);
  return n < 0 ? bounds.length : n;
};

/** 조각을 칸별로 나눈다(글자 하나하나의 가운데 기준 — 6자리 상병코드와 병명은 간격이 1.5pt 뿐이다). */
function byColumn(bounds: number[], items: PdfTextItem[]) {
  const cells: PdfTextItem[][] = Array.from(
    { length: bounds.length + 1 },
    () => [],
  );
  for (const item of items)
    cells[columnOf(bounds, item.x + item.w / 2)]!.push(item);
  return cells;
}

/** 한 칸에 모인 조각 → 글자. 같은 줄은 간격만큼 띄우고, 줄바꿈은 붙여 잇는다(심평원은 낱말 중간에서 줄을 바꾼다). */
function cellText(items: PdfTextItem[]) {
  return toLines(items)
    .map((line) =>
      segments(line.items)
        .map((s) => s.text.trim())
        .filter(Boolean)
        .join(" "),
    )
    .join("");
}

/**
 * 여러 쪽의 글자 조각을 표 하나로 되돌린다. 표를 찾지 못하면 null.
 * 머리글은 첫 쪽 것을 쓰고, 다음 쪽의 같은 머리글은 건너뛰어 행을 이어 붙인다.
 */
export function tableFromPdf(pages: PdfPage[]): PdfTable | null {
  let columns: Column[] | null = null;
  let headerItems: PdfTextItem[] = [];
  let found = 0;
  // 1) 쪽마다 머리글 아래의 본문 줄만 모은다(안내문·쪽 번호·워터마크 제외).
  const bodies: Line[][] = [];
  for (const page of pages) {
    const lines = toLines(
      page.items.filter((i) => !i.rotated && i.s.trim() !== ""),
    );
    const header = findHeader(lines);
    if (header) {
      found += 1;
      if (!columns) {
        columns = header.columns;
        headerItems = lines
          .filter((l) => l.y >= header.bottom - 0.1 && l.y <= header.top + 0.1)
          .flatMap((l) => l.items);
      }
    }
    if (!columns) continue;
    bodies.push(
      lines.filter(
        (l) =>
          (!header || l.y < header.bottom - 0.1) &&
          !NOISE.some((n) => n.test(compact(l))),
      ),
    );
  }
  if (!columns) return null;

  // 2) 모든 쪽의 글자로 칸 경계를 정한다.
  const bounds = boundaries(columns, [
    ...headerItems,
    ...bodies.flatMap((b) => b.flatMap((l) => l.items)),
  ]);
  const dateCol = Math.max(
    0,
    columns.findIndex((c) => /일$|일자/.test(c.label) && !/일수/.test(c.label)),
  );
  const dateOf = (line: Line) =>
    cellText(byColumn(bounds, line.items)[dateCol]!).replace(/\s/g, "");

  // 3) 날짜가 있는 줄이 한 행의 기준이다. 칸 안 글자는 세로 가운데 정렬이라 긴 값은 기준 줄 위아래로 퍼진다.
  //    두 기준 줄 사이의 줄을 칸마다 위·아래 행으로 가른다:
  //    - 줄 간격보다 뚜렷이 넓은 빈틈이 있으면 거기가 행의 경계다.
  //    - 없으면(11줄짜리 약품명처럼 행을 꽉 채운 칸) 위 행이 기준 줄 위에 가진 줄 수만큼 아래로도 가진다(가운데 정렬).
  const rows: string[][] = [];
  for (const body of bodies) {
    const anchors = body
      .filter((l) => DATE.test(dateOf(l)))
      .sort((a, b) => b.y - a.y);
    if (!anchors.length) continue;
    const split = body.map((l) => ({
      y: l.y,
      cells: byColumn(bounds, l.items),
    }));
    const cells: PdfTextItem[][][] = anchors.map(() => columns.map(() => []));
    columns.forEach((_, c) => {
      const parts = split.filter((p) => p.cells[c]!.length);
      const give = (k: number, list: typeof parts) =>
        cells[k]![c]!.push(...list.flatMap((p) => p.cells[c]!));
      const tol = ROW_MIDDLE * anchors[0]!.h;
      let above = parts.filter((p) => p.y > anchors[0]!.y + tol);
      anchors.forEach((anchor, k) => {
        const next = anchors[k + 1];
        const here = parts.filter((p) => Math.abs(p.y - anchor.y) <= tol);
        const between = parts
          .filter((p) => p.y < anchor.y - tol && (!next || p.y > next.y + tol))
          .sort((a, b) => b.y - a.y);
        let mine = between.length;
        if (next) {
          const ys = [anchor.y, ...between.map((p) => p.y), next.y];
          const gaps = ys.slice(1).map((y, n) => ys[n]! - y);
          const widest = gaps.indexOf(Math.max(...gaps));
          mine =
            gaps[widest]! >= ROW_GAP * anchor.h
              ? widest
              : Math.min(above.length, between.length);
        }
        give(k, [...above, ...here, ...between.slice(0, mine)]);
        above = between.slice(mine);
      });
    });
    rows.push(...cells.map((row) => row.map(cellText)));
  }

  if (!rows.length) return null;
  return { headers: columns.map((c) => c.label), rows, pages: found };
}
