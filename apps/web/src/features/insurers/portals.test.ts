import { INSURER_PORTALS, searchPortals } from "./portals";

describe("보험사 전산 바로가기", () => {
  it("주소는 모두 https 이고 이름·주소가 겹치지 않는다", () => {
    for (const p of INSURER_PORTALS)
      expect(new URL(p.url).protocol).toBe("https:");
    expect(new Set(INSURER_PORTALS.map((p) => p.name)).size).toBe(
      INSURER_PORTALS.length,
    );
    expect(new Set(INSURER_PORTALS.map((p) => p.url)).size).toBe(
      INSURER_PORTALS.length,
    );
  });

  it("이름 일부로 찾고, 띄어쓰기·대소문자를 무시한다", () => {
    expect(searchPortals("흥국").map((p) => p.name)).toEqual([
      "흥국생명",
      "흥국화재",
    ]);
    expect(searchPortals("kb 라이프").map((p) => p.name)).toEqual([
      "KB라이프생명",
    ]);
    expect(searchPortals("")).toHaveLength(INSURER_PORTALS.length);
    expect(searchPortals("없는보험사")).toEqual([]);
  });
});
