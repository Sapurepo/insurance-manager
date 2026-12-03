import type {
  ConfirmMessage,
  ConfirmMessageFields,
  ConfirmMessages,
  DisclosureResult,
  MessageRules,
  MessageTone,
  MessageWarning,
} from "./types";

type Template = {
  label: string;
  /** 문안 전체(인사말 + 본문 + 서명) */
  text: string;
  greeting: string;
  body: string;
  signature: string;
};

const template = (
  label: string,
  greeting: string,
  body: string,
  signature: string,
): Template => ({
  label,
  text: `${greeting} ${body} ${signature}`,
  greeting,
  body,
  signature,
});

/** 고객 확인 문안 3종. 문구는 받은 원문 그대로이며 치환 칸만 채운다. */
export const MESSAGE_TEMPLATES: Record<MessageTone, Template> = {
  polite: template(
    "정중형",
    "{고객명} 고객님, 안녕하세요.",
    "보험 가입 전 확인드릴 내용이 있어 연락드렸습니다. 조회된 기록상 최근 5년 내 {진료항목} 진료({기간}, {횟수}회)가 확인됩니다. 가입 시 병력 고지에 포함될 수 있어, 해당 진료가 맞는지와 현재 상태를 알려주시면 정확히 안내드리겠습니다.",
    "{설계사명} 드림",
  ),
  friendly: template(
    "친근형",
    "{고객명}님,",
    "가입 서류 정리하다가 하나만 여쭤볼게요. 기록에 최근 5년 안에 {진료항목} 진료({기간})가 있다고 나와요. 맞는지, 지금은 어떤지 편하게 알려주세요. 나중에 문제 없게 미리 확인하는 거예요.",
    "{설계사명}",
  ),
  brief: template(
    "간결형",
    "{고객명}님,",
    "최근 5년 내 {진료항목} 진료({기간})가 확인됩니다. 맞는지 회신 부탁드립니다. 가입 전 고지에 필요해요.",
    "- {설계사명}",
  ),
};

export const MESSAGE_RULES: MessageRules = {
  confirmOnly: true,
  forbiddenPhrases: [
    "문제가 있",
    "거절될 수",
    "지금 가입",
    "마감 임박",
    "서둘러",
    "보장됩니다",
  ],
  followUpAfterDays: 2,
  followUpMaxTimes: 1,
  piiLevel: "진료항목명",
  rules: [
    "진단을 단정하거나 가입 가능 여부를 말하지 않습니다. 확인 요청만 합니다.",
    "'문제가 있다·거절될 수 있다'는 표현과 '지금 가입·마감 임박·서둘러·보장됩니다' 같은 압박·단정 문구는 쓰지 않습니다.",
    "회신이 없으면 이틀 뒤 한 번만 다시 안내합니다.",
    "주민번호·상세 진단명은 넣지 않고 진료항목명 수준으로만 적습니다.",
  ],
};

const DEFAULT_TONE: MessageTone = "polite";
const PLACEHOLDER = /\{(고객명|진료항목|기간|횟수|설계사명)\}/g;
const SLOT_ORDER = ["{고객명}", "{진료항목}", "{기간}", "{횟수}", "{설계사명}"];
const SLOT_LIKE = /\{(고객명|진료항목|기간|횟수|설계사명)\}/;
// 주민번호로 보이는 숫자(앞 6자리 + 뒤 7자리)
const RRN = /\d{6}\s*-?\s*[1-8]\d{6}/g;

const squash = (s: string) => s.replace(/\s/g, "");

/**
 * 말투 하나의 문안을 만든다. 빈 칸은 지어내지 않고 `{고객명}` 같은 치환 칸을 그대로 남긴 채
 * MESSAGE_PLACEHOLDER_MISSING 으로 알린다. 주민번호로 보이는 숫자는 가려서 내보낸다.
 */
export function buildConfirmMessage(
  fields: ConfirmMessageFields = {},
): ConfirmMessage {
  const tone: MessageTone =
    fields.tone && fields.tone in MESSAGE_TEMPLATES
      ? fields.tone
      : DEFAULT_TONE;
  const t = MESSAGE_TEMPLATES[tone];
  const values: Record<string, string> = {
    고객명: fields.customerName?.trim() ?? "",
    진료항목: fields.itemLabel?.trim() ?? "",
    기간: fields.period?.trim() ?? "",
    횟수: fields.count === undefined ? "" : String(fields.count).trim(),
    설계사명: fields.plannerName?.trim() ?? "",
  };
  const missing = new Set<string>();
  const fill = (text: string) =>
    text.replace(PLACEHOLDER, (slot, name: string) => {
      const value = values[name] ?? "";
      // 값이 비었거나 치환 칸 글자 그대로면 채우지 않는다.
      if (value && !SLOT_LIKE.test(value)) return value;
      missing.add(slot);
      return slot;
    });

  const customSignature = fields.signature?.trim() ?? "";
  const customGreeting = fields.greeting?.trim() ?? "";
  const defaultSignature = fill(t.signature);
  const signatureUsed = customSignature
    ? fill(customSignature)
    : defaultSignature;
  const greetingUsed = fill(customGreeting || t.greeting);
  const signatureDuplicated =
    !!customSignature && squash(signatureUsed) === squash(defaultSignature);

  const raw = [greetingUsed, fill(t.body), signatureUsed].join(" ");
  const text = raw.replace(RRN, "******-*******");

  // 문안에 나오는 순서와 상관없이 늘 같은 순서로 알린다.
  const missingInOrder = SLOT_ORDER.filter((slot) => missing.has(slot));
  const warnings: MessageWarning[] = [];
  if (missing.size)
    warnings.push({
      code: "MESSAGE_PLACEHOLDER_MISSING",
      message: `${missingInOrder.join(", ")} 칸이 비어 있습니다. 채운 뒤에 보내 주세요.`,
    });
  const forbidden = MESSAGE_RULES.forbiddenPhrases.filter((p) =>
    squash(raw).includes(squash(p)),
  );
  if (forbidden.length)
    warnings.push({
      code: "MESSAGE_FORBIDDEN_PHRASE",
      message: `쓰면 안 되는 표현이 들어 있습니다: ${forbidden.join(", ")}. 고친 뒤에 보내 주세요.`,
    });
  if (text !== raw)
    warnings.push({
      code: "MESSAGE_PII_IN_TEXT",
      message:
        "주민번호로 보이는 숫자가 있어 가렸습니다. 문안에는 개인정보를 넣지 마세요.",
    });

  return {
    tone,
    label: t.label,
    text,
    placeholders: [...new Set(t.text.match(PLACEHOLDER) ?? [])],
    missingPlaceholders: missingInOrder,
    signatureUsed,
    signatureDuplicated,
    greetingUsed,
    rules: MESSAGE_RULES,
    warnings,
  };
}

/** 말투 3종을 한 번에(말투 토글·미리보기용). */
export function buildConfirmMessages(
  fields: ConfirmMessageFields = {},
): ConfirmMessages {
  const of = (tone: MessageTone) => buildConfirmMessage({ ...fields, tone });
  const all = {
    polite: of("polite"),
    friendly: of("friendly"),
    brief: of("brief"),
  };
  const selected =
    fields.tone && fields.tone in all ? all[fields.tone] : all[DEFAULT_TONE];
  return {
    ...all,
    selected,
    defaultTone: DEFAULT_TONE,
    rulesText: MESSAGE_RULES.rules.join("\n"),
  };
}

/**
 * 판정 결과의 `severity: 'high'` 항목(입원·수술·주요 질병)으로 진료항목·기간·횟수를 채운다.
 * 넣을 기록이 없으면 문안을 만들지 않고(`text: ''`) MESSAGE_NO_ITEM 으로 알린다.
 */
export function buildConfirmMessageFromResult(
  result: DisclosureResult,
  fields: ConfirmMessageFields = {},
): ConfirmMessage {
  const items = result.customerCheckItems.flatMap((i) =>
    i.severity === "high" && i.messageFields ? [i.messageFields] : [],
  );
  const first = items[0];
  if (!first) {
    const message = buildConfirmMessage(fields);
    return {
      ...message,
      text: "",
      warnings: [
        {
          code: "MESSAGE_NO_ITEM",
          message: "고객에게 확인할 기록이 없어 보낼 내용이 없습니다.",
        },
      ],
    };
  }
  return buildConfirmMessage({
    ...fields,
    itemLabel: items.map((i) => i.itemLabel).join("·"),
    period: first.period,
    count: items.reduce((sum, i) => sum + i.count, 0),
  });
}
