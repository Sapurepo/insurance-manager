import { CRITICAL_DISEASE_KCD_PREFIXES } from "./constants";
import type { CriticalMatch, NormalizedKcd } from "./types";

/**
 * 상병코드를 표준 모양으로. `c189` → C18.9, `AI109`(양방 A·한방 B 접두) → I10.9.
 * `$`(해당없음)나 코드가 아닌 글자는 null.
 */
export function normalizeKcd(input: string): NormalizedKcd | null {
  let s = input.trim().toUpperCase().replace(/[\s.]/g, "");
  if (/^[AB][A-Z]\d{2}/.test(s)) s = s.slice(1);
  const m = /^([A-Z]\d{2})([0-9A-Z]{0,3})$/.exec(s);
  if (!m) return null;
  const base = m[1] ?? "";
  const sub = m[2] ?? "";
  return {
    raw: input,
    full: sub ? `${base}.${sub}` : base,
    base,
    key: `${base}.${`${sub}00`.slice(0, 2)}`,
    sub,
  };
}

function inRange(code: NormalizedKcd, [from, to]: readonly [string, string]) {
  const f = normalizeKcd(from);
  const t = normalizeKcd(to);
  if (!f || !t || code.base < f.base || code.base > t.base) return false;
  // 세분류가 없는 코드(K74)는 범위 안인지 알 수 없어 해당 쪽으로 올린다.
  if (!code.sub) return true;
  const low = f.key;
  const high = t.sub ? `${t.base}.${`${t.sub}99`.slice(0, 2)}` : `${t.base}.ZZ`;
  return code.key >= low && code.key <= high;
}

/**
 * 10대 중대질병 매칭. 코드가 하나도 없을 때만 상병명 글자로 본다(`via: 'name'`).
 * 고혈압·당뇨병·에이즈는 `includeOptionalDiseases` 일 때만.
 */
export function matchCriticalDiseases(
  codes: readonly string[],
  names: readonly string[] = [],
  options: { includeOptionalDiseases?: boolean } = {},
): CriticalMatch[] {
  const defs = CRITICAL_DISEASE_KCD_PREFIXES.filter(
    (d) => options.includeOptionalDiseases || !d.optional,
  );
  const valid = codes.flatMap((c) => normalizeKcd(c) ?? []);
  const out: CriticalMatch[] = [];
  for (const def of defs) {
    if (valid.length) {
      const code = valid.find((c) => def.ranges.some((r) => inRange(c, r)));
      if (code)
        out.push({
          id: def.id,
          disease: def.name,
          via: "code",
          code: code.full,
          optional: def.optional,
        });
      continue;
    }
    const name = names.find((n) =>
      def.keywords.some((k) => n.toUpperCase().includes(k)),
    );
    if (name)
      out.push({
        id: def.id,
        disease: def.name,
        via: "name",
        name,
        optional: def.optional,
      });
  }
  return out;
}
