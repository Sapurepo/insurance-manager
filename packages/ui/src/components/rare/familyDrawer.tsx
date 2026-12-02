/*
 * Rare UI — Family Drawer (https://rareui.com)
 * Copyright (c) 2026 Swami Malode. MIT + Commons Clause + Attribution — ./LICENSE
 *
 * 바꾼 것: 원본은 지갑 데모(영어 화면 4개·전용 아이콘·열기 버튼)가 박혀 있어 껍데기만 남겼다 —
 * 열림 상태·화면 키·내용을 props 로 받는다. 높이 변형·화면 교차 애니메이션은 그대로.
 * 색·글꼴을 구노 토큰으로, dark: 변형 제거(앱에 다크 모드 없음), 전용 글꼴(Open Runde) 제거,
 * 닫기 라벨·서랍 이름(낭독기용) 추가, 직전 높이를 ref 대신 state 로(렌더 중 ref 접근 금지 규칙).
 */
"use client";

import { useState, type ReactNode } from "react";
import { Drawer } from "vaul";
import useMeasure from "react-use-measure";
import { motion, AnimatePresence } from "motion/react";

import { cn } from "../../utils";

const MIN_DURATION = 0.15;
const MAX_DURATION = 0.27;

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-ring";

export type FamilyDrawerProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** 지금 보여 주는 화면의 키. 바뀌면 내용이 교차하고 높이가 따라 움직인다. */
  view: string;
  /** 화면 낭독기용 서랍 이름. */
  title: string;
  /** 닫기 버튼의 낭독 이름. 기본 "닫기". */
  closeLabel?: string;
  /** `view` 에 해당하는 내용. */
  children: ReactNode;
};

export function FamilyDrawer({
  open,
  onOpenChange,
  view,
  title,
  closeLabel = "닫기",
  children,
}: FamilyDrawerProps) {
  const [elementRef, bounds] = useMeasure();
  const [measured, setMeasured] = useState({
    height: 0,
    duration: MIN_DURATION,
  });

  // the bigger the height change, the longer the cross-fade
  if (measured.height !== bounds.height) {
    setMeasured({
      height: bounds.height,
      duration: measured.height
        ? Math.min(
            Math.max(
              Math.abs(bounds.height - measured.height) / 500,
              MIN_DURATION,
            ),
            MAX_DURATION,
          )
        : MIN_DURATION,
    });
  }

  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange}>
      <Drawer.Portal>
        <Drawer.Overlay
          className="bg-dim fixed inset-0 z-[60] backdrop-blur-xs"
          onClick={() => onOpenChange(false)}
        />
        <Drawer.Content
          asChild
          aria-describedby={undefined}
          className="tablet:w-full fixed inset-x-4 bottom-4 z-[60] mx-auto max-w-[361px] overflow-hidden rounded-[36px] bg-white outline-hidden"
        >
          <motion.div animate={{ height: bounds.height }}>
            <Drawer.Title className="sr-only">{title}</Drawer.Title>
            <Drawer.Close asChild>
              <button
                type="button"
                aria-label={closeLabel}
                data-vaul-no-drag=""
                className={cn(
                  "absolute top-7 right-8 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-gray-50 text-gray-600 transition-transform focus:scale-95 active:scale-75",
                  FOCUS,
                )}
              >
                <CloseIcon />
              </button>
            </Drawer.Close>
            <AnimatePresence mode="popLayout">
              <motion.div
                key={view}
                transition={{
                  duration: measured.duration,
                  ease: [0.26, 0.08, 0.25, 1],
                }}
                initial={{ opacity: 0, scale: 0.96 }}
                exit={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                ref={elementRef}
                className="px-6 pt-2.5 pb-12 antialiased"
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

/** 목록 화면 맨 위 제목 줄(닫기 버튼과 같은 높이에 놓인다). */
export function FamilyDrawerTitleBar({ children }: { children: ReactNode }) {
  return (
    <header className="mb-4 flex h-[72px] items-center border-b border-gray-100 pl-2">
      <h2 className="text-h5 text-title">{children}</h2>
    </header>
  );
}

const ROW = {
  default: "bg-gray-50 text-title",
  danger: "bg-danger-50 text-danger",
} as const;

/** 목록 화면의 한 줄 버튼(아이콘 + 글자). */
export function FamilyDrawerButton({
  children,
  onClick,
  variant = "default",
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: keyof typeof ROW;
}) {
  return (
    <button
      type="button"
      data-vaul-no-drag=""
      className={cn(
        "text-ele1-b flex h-12 w-full items-center gap-[15px] rounded-2xl px-4 transition-transform focus:scale-95 active:scale-95",
        FOCUS,
        ROW[variant],
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

const ACTION = {
  gray: "bg-gray-100 text-title",
  primary: "bg-primary text-white",
  danger: "bg-danger text-white",
} as const;

/** 상세 화면 아래의 알약 버튼(취소·확인). 둘을 `flex gap-4` 로 나란히 둔다. */
export function FamilyDrawerSecondaryButton({
  children,
  onClick,
  variant = "gray",
  className,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: keyof typeof ACTION;
  className?: string;
}) {
  return (
    <button
      type="button"
      data-vaul-no-drag=""
      className={cn(
        "text-ele1-b flex h-12 w-full items-center justify-center gap-[15px] rounded-full text-center transition-transform focus:scale-95 active:scale-95",
        FOCUS,
        ACTION[variant],
        className,
      )}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

/** 상세 화면 머리: 큰 아이콘 + 제목 + 설명. */
export function FamilyDrawerHeader({
  icon,
  title,
  description,
}: {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
}) {
  return (
    <header className="mt-[21px]">
      {icon}
      <h2 className="text-h4 text-title mt-2.5">{title}</h2>
      {description && (
        <p className="text-b2-m mt-3 text-gray-600">{description}</p>
      )}
    </header>
  );
}

function CloseIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 12 12"
      fill="none"
      aria-hidden
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        d="M10.4854 1.99998L2.00007 10.4853"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.4854 10.4844L2.00007 1.99908"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
