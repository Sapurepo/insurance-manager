// 날짜는 모두 한국 달력의 YYYY-MM-DD 문자열로 다룬다(시간대 계산 실수를 피하려고 UTC 자정으로만 셈한다).
const DAY_MS = 86_400_000;

const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const todayKst = (now = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(now);

/** b - a (일) */
export const diffDays = (a: string, b: string) =>
  Math.round((utc(b) - utc(a)) / DAY_MS);

export const addDays = (date: string, days: number) =>
  iso(utc(date) + days * DAY_MS);

/** 달력 개월 더하기. 그 달에 없는 날은 말일로(1/31 + 1개월 = 2/28). */
export function addMonths(date: string, months: number) {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  const lastDay = new Date(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return iso(
    Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, lastDay)),
  );
}

/** from 당일 포함, 그 이후 처음 돌아오는 월·일(생일·상령일). 2/29 는 평년에 2/28. */
export function nextAnnual(monthDay: string, from: string) {
  const year = Number(from.slice(0, 4));
  for (const y of [year, year + 1]) {
    const candidate = addMonths(
      `${y}-01-${monthDay.slice(3)}`,
      Number(monthDay.slice(0, 2)) - 1,
    );
    if (candidate >= from) return candidate;
  }
  return from;
}

/** 만 나이 */
export function ageOn(birthDate: string, on: string) {
  const years = Number(on.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return on.slice(5) >= birthDate.slice(5) ? years : years - 1;
}

/** 보험나이: 만 나이에서 6개월 이상 지났으면 한 살 올린다. */
export function insuranceAge(birthDate: string, on: string) {
  const age = ageOn(birthDate, on);
  const lastBirthday = addMonths(birthDate, age * 12);
  return on >= addMonths(lastBirthday, 6) ? age + 1 : age;
}
