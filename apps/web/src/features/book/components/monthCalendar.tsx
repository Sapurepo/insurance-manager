"use client";

import { Button, cn, DeleteButton, Input } from "@insurance/ui";
import { addMonths, todayKst } from "@insurance/domain/dates";
import Link from "next/link";
import { useState } from "react";

import { addReminder, removeRecord } from "../actions";
import { type CalendarKind, calendarEvents } from "../overview";
import { edit, newId, useBook } from "../useBook";

const KIND_LABEL: Record<CalendarKind, string> = {
  todo: "할 일",
  reminder: "알림",
  maturity: "만기",
  birthday: "생일",
};

const KIND_STYLE: Record<CalendarKind, string> = {
  todo: "bg-primary-50 text-primary-700",
  reminder: "bg-warning-50 text-warning-900",
  maturity: "bg-danger-50 text-danger-600",
  birthday: "bg-success-50 text-success-800",
};

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** 월 달력 + 고른 날의 일정. 내 할 일(고객과 무관)은 여기서 넣고 지운다. */
export function MonthCalendar() {
  const book = useBook();
  const today = todayKst();
  const [month, setMonth] = useState(today.slice(0, 7));
  const [picked, setPicked] = useState(today);
  const [text, setText] = useState("");

  const events = calendarEvents(book, month);
  const [y, m] = [Number(month.slice(0, 4)), Number(month.slice(5))];
  const offset = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = [
    ...Array.from({ length: offset }, () => null),
    ...Array.from(
      { length: days },
      (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
    ),
  ];
  const move = (by: number) =>
    setMonth(addMonths(`${month}-01`, by).slice(0, 7));
  const dayEvents = events.filter((e) => e.date === picked);

  const add = () => {
    if (!text.trim()) return;
    const id = newId();
    edit((b, now) => addReminder(b, id, undefined, picked, text, now));
    setText("");
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <Button
            variant="grayLine"
            size="md"
            aria-label="이전 달"
            onClick={() => move(-1)}
          >
            ‹
          </Button>
          <p className="text-b2-m text-title flex-1 text-center">
            {y}년 {m}월
          </p>
          <Button
            variant="grayLine"
            size="md"
            aria-label="다음 달"
            onClick={() => move(1)}
          >
            ›
          </Button>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAYS.map((w) => (
            <span
              key={w}
              className="text-caption1-m py-1 text-center text-gray-600"
            >
              {w}
            </span>
          ))}
          {cells.map((date, i) => {
            if (!date) return <span key={`blank-${i}`} />;
            const count = events.filter((e) => e.date === date).length;
            return (
              <button
                key={date}
                type="button"
                aria-label={`${Number(date.slice(8))}일${count ? `, 일정 ${count}개` : ""}`}
                aria-pressed={date === picked}
                onClick={() => setPicked(date)}
                className={cn(
                  "text-b4-m text-body flex h-11 flex-col items-center justify-center gap-0.5 rounded-lg hover:bg-gray-100",
                  date === today && "text-primary",
                  date === picked && "bg-primary hover:bg-primary text-white",
                )}
              >
                {Number(date.slice(8))}
                <span
                  className={cn(
                    "size-1 rounded-full",
                    count
                      ? date === picked
                        ? "bg-white"
                        : "bg-primary"
                      : "bg-transparent",
                  )}
                />
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <p className="text-b3-m text-title">
          {Number(picked.slice(5, 7))}월 {Number(picked.slice(8))}일
          {picked === today ? " · 오늘" : ""}
        </p>
        {dayEvents.length === 0 ? (
          <p className="text-b4-r text-disabled">일정이 없어요.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {dayEvents.map((e, i) => (
              <li key={`${e.kind}-${i}`} className="flex items-center gap-2">
                <span
                  className={cn(
                    "text-ele3-b shrink-0 rounded-sm px-2 py-0.5 whitespace-nowrap",
                    KIND_STYLE[e.kind],
                  )}
                >
                  {KIND_LABEL[e.kind]}
                </span>
                {e.customerId ? (
                  <Link
                    href={`/customers/${e.customerId}`}
                    title={e.text}
                    className="text-b4-m text-body min-w-0 flex-1 truncate hover:underline"
                  >
                    {e.text}
                  </Link>
                ) : (
                  <span
                    title={e.text}
                    className="text-b4-m text-body min-w-0 flex-1 truncate"
                  >
                    {e.text}
                  </span>
                )}
                {e.kind === "todo" && e.reminderId ? (
                  <DeleteButton
                    label={`${e.text} 지우기`}
                    onConfirm={() =>
                      edit((b, now) =>
                        removeRecord(b, "reminders", e.reminderId!, now),
                      )
                    }
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <Input
            aria-label="할 일"
            placeholder="이 날 할 일 적기"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Button type="submit" size="lg" disabled={!text.trim()}>
            추가
          </Button>
        </form>
      </div>
    </div>
  );
}
