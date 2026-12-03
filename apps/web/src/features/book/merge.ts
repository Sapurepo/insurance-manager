import { type Book, BOOK_SCHEMA, COLLECTIONS } from "./book";

const later = (a: string, b: string) => (a >= b ? a : b);

/**
 * 두 기기의 장부를 레코드 단위로 합친다.
 * - 같은 id 는 updatedAt 이 늦은 쪽(같으면 remote)
 * - 지운 시각이 마지막 수정 이후면 지운 것으로 본다
 */
export function mergeBooks(local: Book, remote: Book): Book {
  const tombstones = { ...remote.tombstones };
  for (const [id, at] of Object.entries(local.tombstones)) {
    tombstones[id] = tombstones[id] ? later(tombstones[id]!, at) : at;
  }

  const merged: Book = {
    schema: BOOK_SCHEMA,
    customers: {},
    contracts: {},
    memos: {},
    reminders: {},
    prefs: {},
    shares: {},
    tombstones,
  };
  for (const c of COLLECTIONS) {
    const l = local[c] as Record<string, { updatedAt: string }>;
    const r = remote[c] as Record<string, { updatedAt: string }>;
    const out = merged[c] as Record<string, { updatedAt: string }>;
    for (const id of new Set([...Object.keys(l), ...Object.keys(r)])) {
      const a = l[id];
      const b = r[id];
      const pick = !a ? b! : !b ? a : a.updatedAt > b.updatedAt ? a : b;
      const deletedAt = tombstones[id];
      if (deletedAt && deletedAt >= pick.updatedAt) continue;
      out[id] = pick;
    }
  }
  return merged;
}

export class DataLossError extends Error {
  constructor(public readonly missing: string[]) {
    super(
      `드라이브에 있던 기록 ${missing.length}건이 사라지는 저장이라 멈췄어요. 데이터는 그대로예요.`,
    );
  }
}

/** 드라이브에 있던 레코드는 새 장부에 남아 있거나 지운 기록이 있어야 한다. 아니면 저장하지 않는다. */
export function assertNoLoss(remote: Book, next: Book) {
  const missing: string[] = [];
  for (const c of COLLECTIONS) {
    for (const id of Object.keys(remote[c])) {
      if (!(id in next[c]) && !(id in next.tombstones)) missing.push(id);
    }
  }
  if (missing.length) throw new DataLossError(missing);
}
