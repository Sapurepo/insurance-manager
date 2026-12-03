"use client";

import { Button, buttonVariants, TaskItem, toast } from "@insurance/ui";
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

  // 이름은 남는 폭만 쓰고 넘치면 말줄임, 오른쪽 묶음(남은 날·멘트 복사·고객 보기)은 줄마다 같은 자리에 둔다.
  // 좁은 화면에서는 묶음을 아랫줄로 내린다.
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => {
        const label = `${item.customerName} · ${DUE_LABEL[item.kind]}${item.kind === "quiet" || !item.detail ? "" : ` · ${item.detail}`}`;
        return (
          <li
            key={`${item.customerId}:${item.key}`}
            className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3"
          >
            <TaskItem
              size="sm"
              truncate
              title={label}
              className="w-full min-w-0 sm:flex-1"
              label={label}
              onSettled={() =>
                edit((b, now) => markHandled(b, item, today, now))
              }
            />
            <div className="flex shrink-0 items-center justify-end gap-2">
              <span className="text-ele3-b w-20 rounded-sm bg-gray-100 px-2 py-0.5 text-center whitespace-nowrap text-gray-700">
                {dday(item)}
              </span>
              <Button
                variant="grayLine"
                size="md"
                onClick={() => void copy(item)}
              >
                멘트 복사
              </Button>
              <Link
                href={`/customers/${item.customerId}`}
                className={buttonVariants({ variant: "grayLine", size: "md" })}
              >
                고객 보기
              </Link>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
