import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// globals.css @theme 의 구노 글자 크기 토큰(--text-*). tailwind-merge 가 모르는 text-* 는 글자색으로 분류해
// text-white 와 text-ele1-m 을 "색 충돌"로 보고 하나를 지워 버린다 — 그래서 글자 크기로 등록한다.
const weights = (base: string, ws: string[]) => ws.map((w) => `${base}-${w}`);
export const TEXT_SIZES = [
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  ...["b1", "b2", "b3", "b4"].flatMap((b) => weights(b, ["r", "m", "b"])),
  ...["ele1", "ele2", "ele3"].flatMap((e) => weights(e, ["m", "b"])),
  ...["caption1", "caption2"].flatMap((c) => weights(c, ["r", "m", "b"])),
];

const twMerge = extendTailwindMerge({
  extend: { theme: { text: TEXT_SIZES } },
});

/** tailwind cn helper */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
