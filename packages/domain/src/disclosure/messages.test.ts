import {
  analyze,
  buildConfirmMessage,
  buildConfirmMessageFromResult,
  buildConfirmMessages,
  MESSAGE_RULES,
  MESSAGE_TEMPLATES,
} from "./index";

const fields = {
  customerName: "고객A",
  itemLabel: "입원",
  period: "2021-12-01 ~ 2026-12-01",
  count: 2,
  plannerName: "테스트설계사",
};

describe("J) 고객 확인 문안 3종 — 말투·치환 칸·서명 칸·금지 규칙", () => {
  it("문안 원문은 한 글자도 다르지 않다", () => {
    expect(MESSAGE_TEMPLATES.polite.text).toBe(
      "{고객명} 고객님, 안녕하세요. 보험 가입 전 확인드릴 내용이 있어 연락드렸습니다. 조회된 기록상 최근 5년 내 {진료항목} 진료({기간}, {횟수}회)가 확인됩니다. 가입 시 병력 고지에 포함될 수 있어, 해당 진료가 맞는지와 현재 상태를 알려주시면 정확히 안내드리겠습니다. {설계사명} 드림",
    );
    expect(MESSAGE_TEMPLATES.friendly.text).toBe(
      "{고객명}님, 가입 서류 정리하다가 하나만 여쭤볼게요. 기록에 최근 5년 안에 {진료항목} 진료({기간})가 있다고 나와요. 맞는지, 지금은 어떤지 편하게 알려주세요. 나중에 문제 없게 미리 확인하는 거예요. {설계사명}",
    );
    expect(MESSAGE_TEMPLATES.brief.text).toBe(
      "{고객명}님, 최근 5년 내 {진료항목} 진료({기간})가 확인됩니다. 맞는지 회신 부탁드립니다. 가입 전 고지에 필요해요. - {설계사명}",
    );
    expect(Object.values(MESSAGE_TEMPLATES).map((t) => t.label)).toEqual([
      "정중형",
      "친근형",
      "간결형",
    ]);
  });

  it("정중형 — 치환 칸을 모두 채운다", () => {
    const m = buildConfirmMessage({ ...fields, tone: "polite" });
    expect(m).toMatchObject({
      tone: "polite",
      label: "정중형",
      missingPlaceholders: [],
      warnings: [],
      signatureUsed: "테스트설계사 드림",
      signatureDuplicated: false,
      greetingUsed: "고객A 고객님, 안녕하세요.",
      placeholders: [
        "{고객명}",
        "{진료항목}",
        "{기간}",
        "{횟수}",
        "{설계사명}",
      ],
    });
    expect(m.text).toBe(
      "고객A 고객님, 안녕하세요. 보험 가입 전 확인드릴 내용이 있어 연락드렸습니다. 조회된 기록상 최근 5년 내 입원 진료(2021-12-01 ~ 2026-12-01, 2회)가 확인됩니다. 가입 시 병력 고지에 포함될 수 있어, 해당 진료가 맞는지와 현재 상태를 알려주시면 정확히 안내드리겠습니다. 테스트설계사 드림",
    );
    expect(m.rules).toBe(MESSAGE_RULES);
  });

  it("친근형·간결형", () => {
    expect(buildConfirmMessage({ ...fields, tone: "friendly" }).text).toBe(
      "고객A님, 가입 서류 정리하다가 하나만 여쭤볼게요. 기록에 최근 5년 안에 입원 진료(2021-12-01 ~ 2026-12-01)가 있다고 나와요. 맞는지, 지금은 어떤지 편하게 알려주세요. 나중에 문제 없게 미리 확인하는 거예요. 테스트설계사",
    );
    const brief = buildConfirmMessage({ ...fields, tone: "brief" });
    expect(brief.text).toBe(
      "고객A님, 최근 5년 내 입원 진료(2021-12-01 ~ 2026-12-01)가 확인됩니다. 맞는지 회신 부탁드립니다. 가입 전 고지에 필요해요. - 테스트설계사",
    );
    expect(brief.placeholders).toEqual([
      "{고객명}",
      "{진료항목}",
      "{기간}",
      "{설계사명}",
    ]);
  });

  it("말투가 비거나 모르는 값이면 정중형", () => {
    expect(buildConfirmMessage(fields).tone).toBe("polite");
    expect(buildConfirmMessage({ ...fields, tone: "rude" as never }).tone).toBe(
      "polite",
    );
  });

  it("빈 칸은 지어내지 않고 치환 칸을 남긴 채 알린다", () => {
    const m = buildConfirmMessage({ tone: "polite", itemLabel: "입원" });
    expect(m.missingPlaceholders).toEqual([
      "{고객명}",
      "{기간}",
      "{횟수}",
      "{설계사명}",
    ]);
    expect(m.warnings.map((w) => w.code)).toEqual([
      "MESSAGE_PLACEHOLDER_MISSING",
    ]);
    expect(m.text).toContain("{고객명} 고객님");
    expect(m.text).toContain("{설계사명} 드림");
    // 간결형에는 횟수 칸이 없으니 횟수가 비어도 괜찮다.
    const noCount = { ...fields, count: undefined };
    expect(buildConfirmMessage({ ...noCount, tone: "brief" }).warnings).toEqual(
      [],
    );
    expect(
      buildConfirmMessage({ ...noCount, tone: "polite" }).missingPlaceholders,
    ).toEqual(["{횟수}"]);
  });

  it("치환 칸 글자를 그대로 넣은 값도 빈 칸으로 본다", () => {
    const m = buildConfirmMessage({
      ...fields,
      customerName: "{고객명}",
      plannerName: "{설계사명}",
    });
    expect(m.missingPlaceholders).toEqual(["{고객명}", "{설계사명}"]);
    expect(m.warnings[0]?.code).toBe("MESSAGE_PLACEHOLDER_MISSING");
  });

  it("서명 칸 — 기본 서명과 같으면 한 번만, 다르면 바꿔 쓴다", () => {
    const same = buildConfirmMessage({
      ...fields,
      signature: "테스트설계사 드림",
    });
    expect(same.signatureDuplicated).toBe(true);
    expect(same.text.split("테스트설계사 드림")).toHaveLength(2);
    expect(same.text.endsWith("안내드리겠습니다. 테스트설계사 드림")).toBe(
      true,
    );

    const custom = buildConfirmMessage({
      ...fields,
      signature: "테스트지점 {설계사명} 올림",
    });
    expect(custom).toMatchObject({
      signatureUsed: "테스트지점 테스트설계사 올림",
      signatureDuplicated: false,
    });
    expect(
      custom.text.endsWith("안내드리겠습니다. 테스트지점 테스트설계사 올림"),
    ).toBe(true);
    expect(custom.text).not.toContain("테스트설계사 드림");
    expect(
      buildConfirmMessage({ ...fields, signature: "  " }).signatureUsed,
    ).toBe("테스트설계사 드림");
  });

  it("인사말 칸 — 비면 기본, 있으면 바꿔 쓴다", () => {
    const m = buildConfirmMessage({
      ...fields,
      greeting: "{고객명}님, 좋은 아침입니다.",
    });
    expect(m.greetingUsed).toBe("고객A님, 좋은 아침입니다.");
    expect(m.text.startsWith("고객A님, 좋은 아침입니다. 보험 가입 전")).toBe(
      true,
    );
    expect(m.text).not.toContain("고객님, 안녕하세요.");
  });

  it.each([
    "문제가 있",
    "거절될 수",
    "지금 가입",
    "마감 임박",
    "서둘러",
    "보장됩니다",
  ])("금지 표현 '%s' 을 알린다", (phrase) => {
    const m = buildConfirmMessage({
      ...fields,
      greeting: `{고객명}님, ${phrase}다는 안내입니다.`,
    });
    expect(m.warnings.map((w) => w.code)).toEqual(["MESSAGE_FORBIDDEN_PHRASE"]);
    expect(m.warnings[0]?.message).toContain(phrase);
  });

  it("기본 문안 3종에는 금지 표현이 없다", () => {
    const all = buildConfirmMessages(fields);
    for (const tone of ["polite", "friendly", "brief"] as const)
      expect(all[tone].warnings).toEqual([]);
  });

  it("주민번호로 보이는 숫자는 가리고 알린다", () => {
    const m = buildConfirmMessage({
      ...fields,
      customerName: "고객A 900101-1234567",
    });
    expect(m.warnings.map((w) => w.code)).toEqual(["MESSAGE_PII_IN_TEXT"]);
    expect(m.text).not.toContain("900101");
    expect(m.text).not.toContain("1234567");
    const plain = buildConfirmMessage({
      ...fields,
      signature: "테스트설계사 9001011234567",
    });
    expect(plain.warnings.map((w) => w.code)).toEqual(["MESSAGE_PII_IN_TEXT"]);
    expect(plain.text).not.toContain("9001011234567");
    // 기간의 날짜는 주민번호가 아니다.
    expect(buildConfirmMessage(fields).warnings).toEqual([]);
  });

  it("공통 규칙은 코드에 고정", () => {
    expect(MESSAGE_RULES).toMatchObject({
      confirmOnly: true,
      followUpAfterDays: 2,
      followUpMaxTimes: 1,
      piiLevel: "진료항목명",
    });
    expect(MESSAGE_RULES.rules).toHaveLength(4);
  });

  it("buildConfirmMessages — 말투 3종 + 고른 말투 + 규칙 글", () => {
    const all = buildConfirmMessages({ ...fields, tone: "brief" });
    expect(all.polite.tone).toBe("polite");
    expect(all.friendly.tone).toBe("friendly");
    expect(all.brief.tone).toBe("brief");
    expect(all.selected).toBe(all.brief);
    expect(all.defaultTone).toBe("polite");
    expect(all.rulesText.split("\n")).toHaveLength(4);
    expect(buildConfirmMessages(fields).selected.tone).toBe("polite");
  });

  describe("판정 결과로 문안 만들기", () => {
    const row = (date: string, extra: Record<string, unknown>) => ({
      date,
      institution: "테스트병원",
      kcd: "K35.8",
      disease: "급성충수염",
      ...extra,
    });
    const names = { customerName: "고객A", plannerName: "테스트설계사" };

    it("입원·수술 기록을 진료항목·기간·횟수로 채운다(상세 병명은 넣지 않는다)", () => {
      const { result } = analyze(
        [
          row("2024-05-01", { visitType: "입원", days: 4 }),
          row("2024-05-02", { visitType: "외래", surgeryName: "충수절제술" }),
        ],
        { asOfDate: "2026-12-01" },
      );
      const m = buildConfirmMessageFromResult(result, {
        ...names,
        tone: "polite",
      });
      expect(m.warnings).toEqual([]);
      expect(m.text).toContain(
        "최근 5년 내 입원·수술 진료(2021-12-01 ~ 2026-12-01, 2회)가 확인됩니다.",
      );
      expect(m.text).not.toContain("충수");
      expect(m.text).not.toContain("K35");
    });

    it("이름 칸이 비면 지어내지 않는다", () => {
      const { result } = analyze(
        [row("2024-05-01", { visitType: "입원", days: 4 })],
        {
          asOfDate: "2026-12-01",
        },
      );
      const m = buildConfirmMessageFromResult(result);
      expect(m.missingPlaceholders).toEqual(["{고객명}", "{설계사명}"]);
      expect(m.text).toContain("입원 진료(2021-12-01 ~ 2026-12-01, 1회)");
    });

    it("확인할 기록이 없으면 보낼 내용이 없다고 알린다", () => {
      const { result } = analyze([row("2026-11-10", { visitType: "외래" })], {
        asOfDate: "2026-12-01",
      });
      const m = buildConfirmMessageFromResult(result, names);
      expect(m.text).toBe("");
      expect(m.warnings.map((w) => w.code)).toEqual(["MESSAGE_NO_ITEM"]);
    });
  });
});
