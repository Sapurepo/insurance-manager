"use client";

import {
  Button,
  buttonVariants,
  cn,
  DeleteButton,
  Input,
  RailToc,
  StepPlayer,
} from "@insurance/ui";
import Link from "next/link";

import { useMe } from "@/features/auth/hooks/useMe";
import { DUTY_NOTICE } from "@/features/disclosure/notice";
import { revokeShare } from "@/features/share/api";
import { SharePanel } from "@/features/share/components/sharePanel";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";

import {
  addMemo,
  addReminder,
  removeCustomer,
  removeRecord,
  setRemodel,
} from "@/features/book/actions";
import {
  buildRemodel,
  type Change,
  contractsOf,
  coverageTotals,
  formatWon,
} from "@/features/book/analysis";
import type { Contract, ContractStatus } from "@/features/book/book";
import { ContractDrawer } from "@/features/book/components/contractDrawer";
import { CustomerDrawer } from "@/features/book/components/customerForm";
import { COVERAGE_CATEGORIES } from "@/features/book/coverageCategory";
import { ageOn, insuranceAge, todayKst } from "@insurance/domain/dates";
import { edit, newId, useBook } from "@/features/book/useBook";

const SECTIONS = [
  { id: "flow", label: "상담 순서" },
  { id: "contracts", label: "계약" },
  { id: "coverage", label: "보장분석" },
  { id: "remodel", label: "리모델링 비교" },
  { id: "share", label: "고객 링크" },
  { id: "memos", label: "메모" },
  { id: "reminders", label: "알림" },
];

const FLOW = ["병력 확인", "기존 보험", "새 제안", "비교표"];

const STATUS_STYLE: Record<ContractStatus, string> = {
  유지: "bg-success-50 text-success-800",
  "가입 예정": "bg-primary-50 text-primary-700",
  만기: "bg-gray-100 text-gray-700",
  해지: "bg-gray-100 text-gray-700",
};

const CHANGE_STYLE: Record<Change, string> = {
  증가: "bg-primary-50 text-primary-700",
  신규: "bg-success-50 text-success-800",
  감소: "bg-warning-50 text-warning-900",
  삭제: "bg-danger-50 text-danger-600",
  같음: "bg-gray-100 text-gray-700",
};

const Badge = ({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) => (
  <span className={cn("text-ele3-b rounded-sm px-2 py-0.5", className)}>
    {children}
  </span>
);

function Section({
  id,
  title,
  action,
  children,
}: {
  id: string;
  title: string;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-xs">
      <div className="flex items-center gap-3">
        <h2 id={id} className="text-h5 text-title mr-auto scroll-mt-24">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function ContractRow({
  contract,
  onEdit,
}: {
  contract: Contract;
  onEdit: () => void;
}) {
  const live = contract.coverages.filter((c) => !c.ended).length;
  const dropping = contract.remodel === "해지";
  // 이름은 남는 폭만큼만 쓰고 넘치면 말줄임, 동작 버튼은 항상 오른쪽 같은 자리에 둔다.
  // 유지 중이 아닌 계약도 "해지로 보기" 자리를 비워 두어 수정·삭제 버튼의 위치가 줄마다 같다.
  return (
    <li className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:gap-3">
      {/* 좁은 화면에서는 이름 줄과 버튼 줄을 나눠, 이름이 버튼에 밀려 한두 글자만 남지 않게 한다. */}
      <div className="flex min-w-0 items-center gap-3 sm:flex-1">
        <Badge className={cn("shrink-0", STATUS_STYLE[contract.status])}>
          {contract.status}
        </Badge>
        <div className="min-w-0 flex-1">
          <p
            className="text-b3-m text-title truncate"
            title={`${contract.insurer} ${contract.productName}`}
          >
            {contract.insurer} {contract.productName}
          </p>
          <p className="text-caption1-m truncate text-gray-600">
            월 {formatWon(contract.monthlyPremium)} · 담보 {live}개
            {contract.startDate ? ` · ${contract.startDate} 계약` : ""}
            {contract.insuredName ? ` · 피보험자 ${contract.insuredName}` : ""}
          </p>
        </div>
      </div>
      <div className="flex shrink-0 items-center justify-end gap-2">
        {/* 좁은 화면에서는 짧은 글자로 줄여 같은 자리를 지킨다. 낭독기에는 항상 전체 이름을 준다. */}
        <div className="w-14 sm:w-36">
          {contract.status === "유지" ? (
            <Button
              variant={dropping ? "danger" : "grayLine"}
              size="md"
              className="w-full px-0"
              aria-pressed={dropping}
              aria-label="비교에서 해지로 보기"
              onClick={() =>
                edit((b, now) => setRemodel(b, contract.id, !dropping, now))
              }
            >
              <span className="sm:hidden">{dropping ? "해지 ✓" : "해지"}</span>
              <span className="hidden sm:inline">
                {dropping ? "비교에서 해지로 봄" : "비교에서 해지로 보기"}
              </span>
            </Button>
          ) : null}
        </div>
        <Button variant="grayLine" size="md" onClick={onEdit}>
          수정
        </Button>
        <DeleteButton
          label={`${contract.productName} 계약 삭제`}
          onConfirm={() =>
            edit((b, now) => removeRecord(b, "contracts", contract.id, now))
          }
        />
      </div>
    </li>
  );
}

export default function CustomerPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const book = useBook();
  const customer = book.customers[id];

  const { data: me } = useMe();
  const [editing, setEditing] = useState(false);
  const [contractOpen, setContractOpen] = useState(false);
  const [contractTarget, setContractTarget] = useState<Contract>();
  const [memo, setMemo] = useState("");
  const [reminder, setReminder] = useState({ date: "", text: "" });

  if (!customer) {
    return (
      <p className="text-b3-r text-body">
        고객을 찾을 수 없어요.{" "}
        <Link href="/customers" className="text-primary hover:underline">
          고객 목록으로
        </Link>
      </p>
    );
  }

  const today = todayKst();
  const contracts = contractsOf(book, id).sort((a, b) =>
    (b.startDate ?? "").localeCompare(a.startDate ?? ""),
  );
  const active = contracts.filter((c) => c.status === "유지");
  const planned = contracts.filter((c) => c.status === "가입 예정");
  const totals = coverageTotals(active);
  const remodel = buildRemodel(contracts);
  const memos = Object.values(book.memos)
    .filter((m) => m.customerId === id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const reminders = Object.values(book.reminders)
    .filter((r) => r.customerId === id)
    .sort((a, b) => a.date.localeCompare(b.date));
  // 상담 순서: 병력 확인 → 기존 보험 → 새 제안 → 비교표. 지금 할 단계를 가리킨다.
  const flowStep = !customer.uwCheck
    ? 0
    : planned.length
      ? 3
      : active.length
        ? 2
        : 1;

  const openContract = (target?: Contract) => {
    setContractTarget(target);
    setContractOpen(true);
  };

  return (
    <div className="flex gap-10">
      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-6 shadow-xs">
          <div className="mr-auto min-w-0">
            <h1 className="text-h3 text-title">{customer.name}</h1>
            <p className="text-b4-r text-body">
              {customer.birthDate
                ? `${customer.birthDate} · 만 ${ageOn(customer.birthDate, today)}세 · 보험나이 ${insuranceAge(customer.birthDate, today)}세`
                : "생년월일 없음"}
              {customer.gender
                ? ` · ${customer.gender === "M" ? "남" : "여"}`
                : ""}
              {customer.phone ? ` · ${customer.phone}` : ""}
            </p>
            {customer.note ? (
              <p className="text-b4-r text-gray-600">{customer.note}</p>
            ) : null}
          </div>
          <Button variant="grayLine" size="md" onClick={() => setEditing(true)}>
            정보 수정
          </Button>
          <DeleteButton
            label={`${customer.name} 고객 삭제`}
            onConfirm={() => {
              // 고객을 지우면 장부의 링크 기록도 지워지므로, 서버에 남은 링크를 먼저 폐기한다.
              for (const s of Object.values(book.shares))
                if (s.customerId === id && !s.revokedAt)
                  void revokeShare(s.serverId).catch(() => {});
              edit((b, now) => removeCustomer(b, id, now));
              router.replace("/customers");
            }}
          />
        </div>

        <Section id="flow" title="상담 순서">
          <StepPlayer
            steps={FLOW.map((label) => ({ label }))}
            value={flowStep}
            showControl={false}
            size={40}
          />
          <ol className="text-caption1-m grid grid-cols-4 gap-2 text-gray-600">
            {FLOW.map((label, i) => (
              <li
                key={label}
                className={cn(i === flowStep && "text-caption1-b text-primary")}
              >
                {i + 1}. {label}
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href={`/customers/${id}/disclosure`}
              className={buttonVariants({
                variant: customer.uwCheck ? "grayLine" : "primary",
                size: "md",
              })}
            >
              병력 확인
            </Link>
            <span className="text-b4-r text-body">
              {customer.uwCheck
                ? `${customer.uwCheck.at} 확인 · 가입 가능(예상) ${customer.uwCheck.eligible} · 확인 필요 ${customer.uwCheck.review} · 고지 해당 ${customer.uwCheck.disclose} (${customer.uwCheck.month} 자료)`
                : "심평원 기록으로 고지 항목과 가입 가능 상품을 먼저 확인하세요."}
            </span>
          </div>
        </Section>

        <Section
          id="contracts"
          title={`계약 ${contracts.length}건`}
          action={
            <Button size="md" onClick={() => openContract()}>
              계약 추가
            </Button>
          }
        >
          {contracts.length === 0 ? (
            <p className="text-b3-r text-disabled">
              아직 계약이 없어요. 기존 보험은 “유지”, 새로 제안할 보험은 “가입
              예정”으로 추가하세요.
            </p>
          ) : (
            <ul className="flex flex-col divide-y divide-gray-200">
              {contracts.map((c) => (
                <ContractRow
                  key={c.id}
                  contract={c}
                  onEdit={() => openContract(c)}
                />
              ))}
            </ul>
          )}
        </Section>

        <Section id="coverage" title="보장분석 — 유지 중인 계약">
          {active.length === 0 ? (
            <p className="text-b3-r text-disabled">유지 중인 계약이 없어요.</p>
          ) : (
            <table className="w-full">
              <tbody className="divide-y divide-gray-200">
                {COVERAGE_CATEGORIES.filter((c) => totals[c] > 0).map((c) => (
                  <tr key={c}>
                    <th
                      scope="row"
                      className="text-b4-m text-body py-2 text-left"
                    >
                      {c}
                    </th>
                    <td className="text-b3-m text-title py-2 text-right whitespace-nowrap">
                      {formatWon(totals[c])}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="text-caption1-r text-disabled">
            담보 이름으로 분야를 나눈 참고용 합계예요. 종수술비는 1~5종을 종별로
            따로 더하고, 종을 모두 합친 금액은 내지 않아요. 지급 기준은 약관이
            우선이에요.
          </p>
        </Section>

        <Section id="remodel" title="리모델링 비교 — 지금 → 변경 후">
          {remodel.unchanged ? (
            <p className="text-b3-r text-disabled">
              비교할 변경이 없어요. 유지 중인 계약을 “비교에서 해지로 보기”로
              표시하거나, “가입 예정” 계약을 추가하면 여기에 비교가 나와요.
            </p>
          ) : (
            <>
              <p className="text-b2-m text-title">
                월 보험료 {formatWon(remodel.premium.before)} →{" "}
                {formatWon(remodel.premium.after)}{" "}
                <span
                  className={cn(
                    "text-b4-b",
                    remodel.premium.diff > 0
                      ? "text-danger-600"
                      : "text-success-800",
                  )}
                >
                  ({remodel.premium.diff > 0 ? "+" : ""}
                  {formatWon(remodel.premium.diff)})
                </span>
              </p>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px]">
                  <thead>
                    <tr className="text-caption1-m text-gray-600">
                      <th scope="col" className="py-2 text-left">
                        분야
                      </th>
                      <th scope="col" className="py-2 text-right">
                        지금
                      </th>
                      <th scope="col" className="py-2 text-right">
                        변경 후
                      </th>
                      <th scope="col" className="py-2 text-right">
                        변화
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {remodel.rows.map((r) => (
                      <tr key={r.category}>
                        <th
                          scope="row"
                          className="text-b4-m text-body py-2 text-left"
                        >
                          {r.category}
                        </th>
                        <td className="text-b4-r text-body py-2 text-right whitespace-nowrap">
                          {formatWon(r.before)}
                        </td>
                        <td className="text-b4-m text-title py-2 text-right whitespace-nowrap">
                          {formatWon(r.after)}
                        </td>
                        <td className="py-2 text-right whitespace-nowrap">
                          <Badge className={CHANGE_STYLE[r.change]}>
                            {r.change}
                            {r.diff
                              ? ` ${r.diff > 0 ? "+" : ""}${formatWon(r.diff)}`
                              : ""}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Section>

        <Section id="share" title="고객 링크">
          <SharePanel customer={customer} plannerName={me?.name ?? ""} />
        </Section>

        <Section id="memos" title="메모">
          <p className="text-caption1-r text-body rounded-xl bg-gray-50 p-3">
            {DUTY_NOTICE}
          </p>
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!memo.trim()) return;
              edit((b, now) => addMemo(b, newId(), id, memo, now));
              setMemo("");
            }}
          >
            <Input
              aria-label="메모"
              placeholder="상담 내용 적기"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
            />
            <Button type="submit" size="lg" disabled={!memo.trim()}>
              추가
            </Button>
          </form>
          <ul className="flex flex-col divide-y divide-gray-200">
            {memos.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-2">
                <div className="mr-auto min-w-0">
                  <p className="text-b3-r text-title break-words">{m.body}</p>
                  <p className="text-caption1-r text-gray-600">
                    {m.createdAt.slice(0, 10)}
                  </p>
                </div>
                <DeleteButton
                  label="메모 삭제"
                  onConfirm={() =>
                    edit((b, now) => removeRecord(b, "memos", m.id, now))
                  }
                />
              </li>
            ))}
          </ul>
        </Section>

        <Section id="reminders" title="알림">
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!reminder.date || !reminder.text.trim()) return;
              edit((b, now) =>
                addReminder(b, newId(), id, reminder.date, reminder.text, now),
              );
              setReminder({ date: "", text: "" });
            }}
          >
            <Input
              type="date"
              aria-label="알릴 날"
              value={reminder.date}
              onChange={(e) =>
                setReminder({ ...reminder, date: e.target.value })
              }
              className="w-44"
            />
            <Input
              aria-label="알림 내용"
              placeholder="그날 연락할 내용"
              value={reminder.text}
              onChange={(e) =>
                setReminder({ ...reminder, text: e.target.value })
              }
              className="min-w-40 flex-1"
            />
            <Button
              type="submit"
              size="lg"
              disabled={!reminder.date || !reminder.text.trim()}
            >
              추가
            </Button>
          </form>
          <ul className="flex flex-col divide-y divide-gray-200">
            {reminders.map((r) => (
              <li key={r.id} className="flex items-center gap-3 py-2">
                <p
                  className={cn(
                    "text-b3-r text-title mr-auto",
                    r.done && "text-disabled line-through",
                  )}
                >
                  {r.date} · {r.text}
                </p>
                <DeleteButton
                  label="알림 삭제"
                  onConfirm={() =>
                    edit((b, now) => removeRecord(b, "reminders", r.id, now))
                  }
                />
              </li>
            ))}
          </ul>
        </Section>
      </div>

      <aside className="hidden w-44 shrink-0 lg:block">
        <div className="sticky top-24">
          <RailToc items={SECTIONS} title="이 고객" />
        </div>
      </aside>

      <CustomerDrawer
        open={editing}
        onOpenChange={setEditing}
        customer={customer}
      />
      <ContractDrawer
        open={contractOpen}
        onOpenChange={setContractOpen}
        customerId={id}
        contract={contractTarget}
      />
    </div>
  );
}
