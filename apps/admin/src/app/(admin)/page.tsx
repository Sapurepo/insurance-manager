"use client";

import { Button, cn, DeleteButton, Input } from "@insurance/ui";
import { useState } from "react";

import {
  useAddPayment,
  useRevertPayment,
  useSetBlocked,
  useSubscribers,
} from "@/features/admin/hooks/useAdmin";
import type { AccessStatus, Subscriber } from "@/features/admin/types";

const STATUS: Record<AccessStatus, { label: string; className: string }> = {
  trial: { label: "체험", className: "bg-primary-50 text-primary-700" },
  active: { label: "정식", className: "bg-success-50 text-success-800" },
  expired: { label: "만료", className: "bg-gray-100 text-gray-700" },
  blocked: { label: "정지", className: "bg-danger-50 text-danger-600" },
};

const date = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));

function PaymentForm({ id }: { id: string }) {
  const addPayment = useAddPayment();
  const [depositorName, setDepositorName] = useState("");
  const [amount, setAmount] = useState("");
  const [days, setDays] = useState("30");

  return (
    <form
      className="flex flex-wrap items-end gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        addPayment.mutate(
          {
            id,
            input: {
              depositorName,
              amount: Number(amount),
              days: Number(days),
            },
          },
          { onSuccess: () => (setDepositorName(""), setAmount("")) },
        );
      }}
    >
      <label className="text-caption1-m text-body flex flex-col gap-1">
        입금자명
        <Input
          required
          value={depositorName}
          onChange={(e) => setDepositorName(e.target.value)}
          className="w-32"
        />
      </label>
      <label className="text-caption1-m text-body flex flex-col gap-1">
        금액(원)
        <Input
          required
          type="number"
          min={0}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="w-32"
        />
      </label>
      <label className="text-caption1-m text-body flex flex-col gap-1">
        연장(일)
        <Input
          required
          type="number"
          min={1}
          max={366}
          value={days}
          onChange={(e) => setDays(e.target.value)}
          className="w-24"
        />
      </label>
      <Button type="submit" size="lg" disabled={addPayment.isPending}>
        입금 확인
      </Button>
    </form>
  );
}

function SubscriberRow({ s }: { s: Subscriber }) {
  const revert = useRevertPayment();
  const setBlocked = useSetBlocked();
  const status = STATUS[s.access.status];
  const blocked = s.access.status === "blocked";

  return (
    <li className="flex flex-col gap-4 rounded-md bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center gap-3">
        <span
          className={cn("text-ele3-b rounded-sm px-2 py-0.5", status.className)}
        >
          {status.label}
        </span>
        <span className="text-b2-m text-title">{s.name ?? "(이름 없음)"}</span>
        <span className="text-b4-r text-body">{s.email}</span>
        <span className="text-b4-r mr-auto text-gray-600">
          체험 ~{date(s.access.trialEndsAt)}
          {s.access.activeUntil ? ` · 이용 ~${date(s.access.activeUntil)}` : ""}
        </span>
        <Button
          variant={blocked ? "grayLine" : "danger"}
          size="md"
          onClick={() => setBlocked.mutate({ id: s.id, blocked: !blocked })}
        >
          {blocked ? "정지 해제" : "이용 정지"}
        </Button>
      </div>

      {s.payments.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {s.payments.map((p) => (
            <li
              key={p.id}
              className="text-b4-r text-body flex items-center gap-3"
            >
              <span
                className={cn(p.revertedAt && "text-disabled line-through")}
              >
                {date(p.confirmedAt)} · {p.depositorName} ·{" "}
                {p.amount.toLocaleString("ko-KR")}원 · +{p.days}일 · 확인{" "}
                {p.confirmedBy}
              </span>
              {p.revertedAt ? (
                <span className="text-caption1-m text-disabled">
                  되돌림 {date(p.revertedAt)}
                </span>
              ) : (
                <DeleteButton
                  label="입금 되돌리기"
                  onConfirm={() => revert.mutate(p.id)}
                />
              )}
            </li>
          ))}
        </ul>
      ) : null}

      <PaymentForm id={s.id} />
    </li>
  );
}

export default function SubscribersPage() {
  const { data, isLoading } = useSubscribers();

  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-h4 text-title">구독자</h1>
      {isLoading ? (
        <p className="text-b3-r text-disabled">불러오는 중…</p>
      ) : null}
      {data?.length === 0 ? (
        <p className="text-b3-r text-body">아직 가입한 설계사가 없어요.</p>
      ) : null}
      <ul className="flex flex-col gap-3">
        {data?.map((s) => (
          <SubscriberRow key={s.id} s={s} />
        ))}
      </ul>
    </section>
  );
}
