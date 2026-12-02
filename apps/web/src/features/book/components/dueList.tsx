"use client";

import { Button, TaskItem, toast } from "@insurance/ui";
import Link from "next/link";

import { markHandled } from "../actions";
import { todayKst } from "@insurance/domain/dates";
import { DUE_LABEL, type DueItem, dueMessage, dueToday } from "../dueToday";
import { edit, useBook } from "../useBook";

const dday = (item: DueItem) =>
  item.kind === "quiet"
    ? item.detail
    : item.dday === 0
      ? "오늘"
      : item.dday > 0
        ? `D-${item.dday}`
        : `${-item.dday}일 지남`;

/** 오늘 연락할 고객. 체크하면 그 신호는 다시 뜨지 않고 마지막 연락일이 오늘이 된다. */
export function DueList({ planner }: { planner: string }) {
  const book = useBook();
  const today = todayKst();
  const items = dueToday(book, today);

  const copy = async (item: DueItem) => {
    try {
      await navigator.clipboard.writeText(dueMessage(item, planner));
      toast.success("멘트를 복사했어요.", {
        description: "카카오톡에 붙여 넣으세요.",
      });
    } catch {
      toast.error("복사하지 못했어요.");
    }
  };

  if (items.length === 0) {
    return (
      <p className="text-b3-r text-disabled">오늘 연락할 고객이 없어요.</p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => (
        <li
          key={`${item.customerId}:${item.key}`}
          className="flex flex-wrap items-center gap-x-3 gap-y-1"
        >
          <TaskItem
            size="sm"
            className="min-w-0 flex-1"
            label={`${item.customerName} · ${DUE_LABEL[item.kind]}${item.kind === "quiet" || !item.detail ? "" : ` · ${item.detail}`}`}
            onSettled={() => edit((b, now) => markHandled(b, item, today, now))}
          />
          <span className="text-ele3-b rounded-sm bg-gray-100 px-2 py-0.5 text-gray-700">
            {dday(item)}
          </span>
          <Button variant="grayLine" size="sm" onClick={() => void copy(item)}>
            멘트 복사
          </Button>
          <Link
            href={`/customers/${item.customerId}`}
            className="text-ele3-m text-primary hover:underline"
          >
            고객 보기
          </Link>
        </li>
      ))}
    </ul>
  );
}
