"use client";

import { Button } from "@insurance/ui";
import { useEffect, useRef } from "react";

import type { Me } from "@/features/auth/types";
import { ROOT_FOLDER } from "../driveFiles";
import { connectDrive, setWritable, useBookState } from "../store";

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

/** 드라이브에 연결돼 장부가 열렸을 때만 안쪽 화면을 그린다. 연결·오류 안내도 여기서 한다. */
export function BookGate({
  me,
  children,
}: {
  me: Me;
  children: React.ReactNode;
}) {
  const s = useBookState();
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

  // 화면을 열면 한 번 자동으로 연결해 본다. 보관한 토큰이 있거나 브라우저가 구글 창을 허용하면 버튼 없이 열린다.
  const tried = useRef(false);
  useEffect(() => {
    if (tried.current || !CLIENT_ID) return;
    tried.current = true;
    if (s.status === "idle")
      void connectDrive(CLIENT_ID, me.email, { quiet: true });
  }, [s.status, me.email]);

  if (!s.book) {
    const connecting = s.status === "connecting";
    return (
      <section className="max-w-section-lg flex flex-col gap-4 rounded-2xl bg-white p-6 shadow-sm">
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
          disabled={connecting || !CLIENT_ID}
        >
          {connecting ? "드라이브 확인 중…" : "드라이브 연결하기"}
        </Button>
      </section>
    );
  }

  return (
    <>
      {s.status === "reconnect" || s.status === "error" ? (
        <div
          role="alert"
          className="bg-warning-50 mb-4 flex flex-wrap items-center gap-3 rounded-xl px-4 py-3"
        >
          <p className="text-b4-m text-warning-900 mr-auto">{s.error}</p>
          {s.status === "reconnect" ? (
            <Button size="md" onClick={connect}>
              다시 연결
            </Button>
          ) : null}
        </div>
      ) : null}
      {children}
    </>
  );
}

const time = (iso: string) =>
  new Intl.DateTimeFormat("ko-KR", {
    timeStyle: "short",
    timeZone: "Asia/Seoul",
  }).format(new Date(iso));

/** 헤더에 두는 저장 상태 한 줄. */
export function SaveStatus() {
  const s = useBookState();
  if (!s.book) return null;
  const text = s.saving
    ? "저장 중…"
    : s.dirty
      ? "저장 대기"
      : s.savedAt
        ? `${time(s.savedAt)} 저장됨`
        : "드라이브와 같음";
  return (
    <span className="text-caption1-m text-gray-600" aria-live="polite">
      {text}
    </span>
  );
}
