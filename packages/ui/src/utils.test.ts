import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { cn, TEXT_SIZES } from "./utils";

describe("cn", () => {
  it("merges class names", () => {
    expect(cn("a", "b")).toBe("a b");
  });

  it("dedupes conflicting tailwind classes (last wins)", () => {
    expect(cn("p-2", "p-4")).toBe("p-4");
  });

  it("drops falsy values", () => {
    expect(cn("a", false, null, undefined, "b")).toBe("a b");
  });
});

describe("cn — 구노 글자 크기 토큰", () => {
  it("글자색과 글자 크기 토큰은 서로 지우지 않는다", () => {
    expect(cn("bg-primary text-white", "text-ele1-m")).toBe(
      "bg-primary text-white text-ele1-m",
    );
    expect(cn("text-ele3-b", "text-primary-700")).toBe(
      "text-ele3-b text-primary-700",
    );
  });

  it("같은 종류끼리는 나중 것이 이긴다", () => {
    expect(cn("text-b2-r", "text-ele1-m")).toBe("text-ele1-m");
    expect(cn("text-white", "text-primary")).toBe("text-primary");
  });

  it("globals.css 의 글자 크기 토큰과 목록이 같다(토큰을 추가하면 여기도)", () => {
    const css = readFileSync(join(__dirname, "styles/globals.css"), "utf8");
    const declared = [...css.matchAll(/--text-([a-z0-9-]+?):/g)]
      .map((m) => m[1])
      .filter((name) => !name!.includes("--"));
    expect([...TEXT_SIZES].sort()).toEqual([...new Set(declared)].sort());
  });
});

describe("buttonVariants", () => {
  it("테두리 있는 변형에서 기본 투명 테두리가 남지 않는다(링크에 입혀도 테두리가 보임)", async () => {
    const { buttonVariants } = await import("./components/button");
    const cls = buttonVariants({ variant: "grayLine", size: "md" });
    expect(cls).toContain("border-gray-300");
    expect(cls).not.toContain("border-transparent");
    expect(buttonVariants({ variant: "primary" })).toContain(
      "border-transparent",
    );
  });
});
