"use client";

import type { HiraRecord } from "@insurance/domain/disclosure";
import {
  matchProducts,
  monthsStale,
  parseCoverage,
  type ProductMatch,
  type Verdict,
  VERDICT_LABEL,
} from "@insurance/domain/uw";
import { Button, cn, toast } from "@insurance/ui";
import { useEffect, useState } from "react";

import {
  addProposal,
  saveUwCheck,
  setUwPref,
  uwPref,
} from "@/features/book/actions";
import { formatWon } from "@/features/book/analysis";
import type { Customer } from "@/features/book/book";
import { editBook } from "@/features/book/store";
import { edit, newId, useBook } from "@/features/book/useBook";
import { usePack } from "../usePack";

const VERDICT_STYLE: Record<Verdict, string> = {
  eligible: "bg-success-50 text-success-800",
  review: "bg-warning-50 text-warning-900",
  disclose: "bg-danger-50 text-danger-600",
  excluded: "bg-gray-100 text-gray-700",
};

const ANSWER_TEXT = {
  O: "해당",
  "?": "확인 필요",
  X: "조회자료 없음",
} as const;

function ProductRow({
  match,
  pinned,
  hidden,
  customer,
}: {
  match: ProductMatch;
  pinned: boolean;
  hidden: boolean;
  customer?: Customer;
}) {
  const [open, setOpen] = useState(false);
  const { product, key } = match;

  const propose = () => {
    if (!customer) return;
    edit((b, now) =>
      addProposal(
        b,
        newId(),
        customer.id,
        {
          insurer: product.insurer,
          productName: `${product.name} · ${product.uw}`,
          type: product.family || undefined,
          monthlyPremium: product.price?.monthly ?? 0,
          coverages: product.coverages.map(parseCoverage),
        },
        now,
      ),
    );
    toast.success("새 제안(가입 예정)에 추가했어요.", {
      description: "고객 화면의 리모델링 비교에서 볼 수 있어요.",
    });
  };

  return (
    <li className="flex flex-col gap-2 py-3">
      {/* 이름은 말줄임, 버튼 묶음은 오른쪽 같은 자리. 좁은 화면에서는 묶음을 아랫줄로. */}
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <span
            className={cn(
              "text-ele3-b rounded-sm px-2 py-0.5",
              VERDICT_STYLE[match.verdict],
            )}
          >
            {VERDICT_LABEL[match.verdict]}
          </span>
          <div className="min-w-0 flex-1">
            <p
              className="text-b3-m text-title truncate"
              title={`${product.insurer} ${product.name}`}
            >
              {pinned ? "📌 " : ""}
              {product.insurer} {product.name}
            </p>
            <p className="text-caption1-m truncate text-gray-600">
              {[
                product.uw,
                product.family,
                product.renewal,
                product.price
                  ? `월 ${formatWon(product.price.monthly)}${product.price.basis ? `(${product.price.basis})` : ""}`
                  : "",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
          <Button
            variant="grayLine"
            size="md"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? "질문 접기" : "질문 보기"}
          </Button>
          <Button
            variant="grayLine"
            size="md"
            aria-pressed={pinned}
            onClick={() =>
              edit((b, now) => setUwPref(b, key, "pinned", !pinned, now))
            }
          >
            {pinned ? "고정 해제" : "고정"}
          </Button>
          <Button
            variant="grayLine"
            size="md"
            aria-pressed={hidden}
            onClick={() =>
              edit((b, now) => setUwPref(b, key, "hidden", !hidden, now))
            }
          >
            {hidden ? "숨김 해제" : "숨기기"}
          </Button>
          {customer && match.verdict !== "excluded" ? (
            <Button size="md" onClick={propose}>
              제안에 추가
            </Button>
          ) : null}
        </div>
      </div>
      {open ? (
        <ul className="flex flex-col gap-1 rounded-xl bg-gray-50 p-3">
          {match.excludedReason ? (
            <li className="text-b4-r text-body">{match.excludedReason}</li>
          ) : null}
          {match.questions.map((q) => (
            <li key={q.question.label} className="text-b4-r text-body">
              <b className="text-b4-b text-title">
                {q.question.label} — {ANSWER_TEXT[q.answer]}
              </b>
              <br />
              {q.note}
              {q.rows.length ? ` (자료 ${q.rows.join("·")}번 줄)` : ""}
            </li>
          ))}
          {product.note ? (
            <li className="text-caption1-m text-gray-600">{product.note}</li>
          ) : null}
        </ul>
      ) : null}
    </li>
  );
}

/** 가입 가능 상품 — 자료팩의 상품 전체를 한 번에 판정해 보여 주고, 설계사가 숨기기·고정으로 정리한다. */
export function ProductList({
  records,
  asOfDate,
  customer,
}: {
  records: readonly HiraRecord[];
  asOfDate: string;
  customer?: Customer;
}) {
  const book = useBook();
  const { pack, loading, reason } = usePack();
  const [showAll, setShowAll] = useState(false);
  const pref = uwPref(book);

  const matches = pack
    ? matchProducts(pack, records, {
        asOfDate,
        birthDate: customer?.birthDate,
        gender: customer?.gender,
      })
    : [];
  const count = (v: Verdict) => matches.filter((m) => m.verdict === v).length;
  const eligible = count("eligible");
  const review = count("review");
  const disclose = count("disclose");
  const customerId = customer?.id;
  const month = pack?.month;

  // 병력 확인을 했다는 사실만 고객에 남긴다(날짜·기준월·개수). 병명·기록은 저장하지 않는다.
  // 읽기 전용이면 조용히 건너뛴다(editBook 이 false 를 돌려줄 뿐).
  const prev = customer?.uwCheck;
  const same =
    prev?.at === asOfDate &&
    prev.month === month &&
    prev.eligible === eligible &&
    prev.review === review &&
    prev.disclose === disclose;
  useEffect(() => {
    if (!customerId || !month || same) return;
    editBook((b, now) =>
      saveUwCheck(
        b,
        customerId,
        { at: asOfDate, month, eligible, review, disclose },
        now,
      ),
    );
  }, [customerId, month, same, asOfDate, eligible, review, disclose]);

  if (loading)
    return <p className="text-b3-r text-disabled">상품 자료를 불러오는 중…</p>;
  if (!pack) return <p className="text-b3-r text-body">{reason}</p>;

  const stale = monthsStale(pack.month, asOfDate);
  const isPinned = (m: ProductMatch) => pref.pinned.includes(m.key);
  const isHidden = (m: ProductMatch) => pref.hidden.includes(m.key);
  // 기본 목록 = 가입 가능·확인 필요(숨긴 것 제외). 고정한 상품은 항상 보인다.
  const visible = matches
    .filter(
      (m) =>
        isPinned(m) ||
        showAll ||
        (!isHidden(m) && (m.verdict === "eligible" || m.verdict === "review")),
    )
    .sort((a, b) => Number(isPinned(b)) - Number(isPinned(a)));
  const rest = matches.length - visible.length;

  return (
    <div className="flex flex-col gap-3">
      <p className="text-b4-m text-body">
        {pack.title || `${pack.month} 상품 자료`} · 기준월 {pack.month}
        {pack.sample ? " · 예시 자료" : ""} · 가입 가능(예상) {eligible} · 확인
        필요 {review} · 고지 해당 {disclose}
      </p>
      {stale >= 1 ? (
        <p
          role="status"
          className="text-b4-m bg-warning-50 text-warning-900 rounded-md px-3 py-2"
        >
          {stale}개월 지난 자료예요. 판매 조건이 바뀌었을 수 있어요.
        </p>
      ) : null}
      {visible.length === 0 ? (
        <p className="text-b3-r text-disabled">보여 줄 상품이 없어요.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-200">
          {visible.map((m) => (
            <ProductRow
              key={m.key}
              match={m}
              pinned={isPinned(m)}
              hidden={isHidden(m)}
              customer={customer}
            />
          ))}
        </ul>
      )}
      {rest > 0 || showAll ? (
        <Button
          variant="grayLine"
          size="md"
          className="self-start"
          onClick={() => setShowAll(!showAll)}
        >
          {showAll
            ? "가입 가능·확인 필요만 보기"
            : `고지 해당·대상 밖·숨긴 상품 ${rest}개도 보기`}
        </Button>
      ) : null}
      <p className="text-caption1-r text-disabled">
        참고용 예상이에요. 청약서 질문 원문과 보험사 전산 심사가 최종이에요.
      </p>
    </div>
  );
}
