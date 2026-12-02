"use client";

import { Button, DeleteButton, Input } from "@insurance/ui";
import { useEffect, useState } from "react";

import type { Me } from "@/features/auth/types";
import { addCustomer, removeCustomer } from "../actions";
import { ROOT_FOLDER } from "../driveFiles";
import { connectDrive, editBook, setWritable, useBookState } from "../store";

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

const time = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  }).format(new Date(iso));

export function BookPanel({ me }: { me: Me }) {
  const s = useBookState();
  const [name, setName] = useState("");
  const canWrite = me.access.canWrite;

  useEffect(() => setWritable(canWrite), [canWrite]);

  // 저장 전에 탭을 닫으면 변경이 사라지므로 묻는다.
  useEffect(() => {
    if (!s.dirty && !s.saving) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [s.dirty, s.saving]);

  const connect = () => void connectDrive(CLIENT_ID, me.email);

  if (
    s.status === "idle" ||
    s.status === "connecting" ||
    (s.status === "error" && !s.book)
  ) {
    return (
      <section className="flex flex-col gap-4 rounded-md bg-white p-6 shadow-sm">
        <h2 className="text-h4 text-title">내 구글 드라이브 연결</h2>
        <p className="text-b3-r text-body">
          고객 정보는 내 드라이브의 <b className="text-b3-b">{ROOT_FOLDER}</b>{" "}
          폴더에만 저장돼요. 이 서비스 서버로는 보내지 않아요. 이 앱이 만든
          파일만 읽고 쓸 수 있고, 다른 드라이브 파일은 볼 수 없어요.
        </p>
        {s.error ? (
          <p
            role="alert"
            className="text-b4-m bg-danger-50 text-danger-600 rounded-md px-3 py-2"
          >
            {s.error}
          </p>
        ) : null}
        <Button
          size="lg"
          className="self-start"
          onClick={connect}
          disabled={s.status === "connecting" || !CLIENT_ID}
        >
          {s.status === "connecting"
            ? "드라이브 확인 중…"
            : "드라이브 연결하기"}
        </Button>
      </section>
    );
  }

  const book = s.book!;
  const customers = Object.values(book.customers).sort((a, b) =>
    a.name.localeCompare(b.name, "ko"),
  );
  const saveText = s.saving
    ? "저장 중…"
    : s.dirty
      ? "저장 대기"
      : s.savedAt
        ? `${time(s.savedAt)} 저장됨`
        : "드라이브와 같음";

  return (
    <section className="flex flex-col gap-4 rounded-md bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-h4 text-title mr-auto">
          고객 {customers.length}명
        </h2>
        <span className="text-b4-m text-gray-600" aria-live="polite">
          {saveText}
        </span>
      </div>

      {s.status === "reconnect" || s.status === "error" ? (
        <div
          role="alert"
          className="bg-warning-50 flex flex-wrap items-center gap-3 rounded-md px-3 py-2"
        >
          <p className="text-b4-m text-warning-900 mr-auto">{s.error}</p>
          {s.status === "reconnect" ? (
            <Button size="sm" onClick={connect}>
              다시 연결
            </Button>
          ) : null}
        </div>
      ) : null}

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!name.trim()) return;
          editBook((b, now) => addCustomer(b, name, now, crypto.randomUUID()));
          setName("");
        }}
      >
        <Input
          aria-label="고객 이름"
          placeholder={canWrite ? "고객 이름" : "읽기 전용이에요"}
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={!canWrite}
          className="max-w-xs"
        />
        <Button type="submit" size="lg" disabled={!canWrite || !name.trim()}>
          고객 추가
        </Button>
      </form>

      {customers.length === 0 ? (
        <p className="text-b3-r text-disabled">아직 고객이 없어요.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-gray-200">
          {customers.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2">
              <span className="text-b2-m text-title mr-auto">{c.name}</span>
              {canWrite ? (
                <DeleteButton
                  label={`${c.name} 고객 삭제`}
                  onConfirm={() =>
                    editBook((b, now) => removeCustomer(b, c.id, now))
                  }
                />
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
