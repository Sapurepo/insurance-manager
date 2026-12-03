"use client";

import { Button, cn, DeleteButton, Input, Select, toast } from "@insurance/ui";
import { todayKst } from "@insurance/domain/dates";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { saveShare } from "@/features/book/actions";
import type { Customer, Share } from "@/features/book/book";
import { edit, newId, useBook } from "@/features/book/useBook";
import {
  createShare,
  reissueShare,
  revokeShare,
  SHARES_KEY,
  type ShareMeta,
  useShares,
} from "../api";
import { seal } from "../crypto";
import {
  buildSnapshot,
  plannerComplete,
  type SharePlanner,
  type ShareSnapshot,
} from "../snapshot";
import { ShareView } from "./shareView";

const FIELDS: { key: keyof SharePlanner; label: string; hint?: string }[] = [
  { key: "name", label: "담당 설계사" },
  { key: "affiliation", label: "소속" },
  { key: "phone", label: "연락처" },
  { key: "complianceNo", label: "준법감시필 번호" },
  {
    key: "complianceUntil",
    label: "준법감시필 유효기간",
    hint: "예: 2027-12-31",
  },
];

const fullUrl = (path: string) => `${window.location.origin}${path}`;

/** 서버의 열람 정보와 장부 기록을 합쳐 한 줄의 상태를 낸다. */
export function shareStatus(share: Share, meta: ShareMeta | undefined) {
  if (share.revokedAt || meta?.revokedAt) return "폐기";
  if (share.expiresAt <= new Date().toISOString()) return "만료";
  if (!meta) return "확인 중";
  return meta.viewCount ? `열람 ${meta.viewCount}회` : "미열람";
}

/** 고객 링크 만들기·관리. 보내기 전에 고객이 볼 화면 그대로를 보여 주고, 확인 체크를 받아야 만든다(G-31). */
export function SharePanel({
  customer,
  plannerName,
}: {
  customer: Customer;
  plannerName: string;
}) {
  const book = useBook();
  const queryClient = useQueryClient();
  const { data: metas } = useShares();
  // 법정 고지 칸은 마지막으로 보낸 링크의 값을 이어 쓴다(따로 저장하지 않는다).
  const last = Object.values(book.shares).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )[0]?.snapshot as ShareSnapshot | undefined;
  const [planner, setPlanner] = useState<SharePlanner>(
    last?.planner ?? {
      name: plannerName,
      affiliation: "",
      phone: "",
      complianceNo: "",
      complianceUntil: "",
    },
  );
  const [days, setDays] = useState(14);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);

  const today = todayKst();
  const snapshot = buildSnapshot(book, customer.id, planner, today);
  const ready = plannerComplete(planner) && snapshot.contracts.length > 0;
  const mine = Object.values(book.shares)
    .filter((s) => s.customerId === customer.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const copy = async (path: string) => {
    await navigator.clipboard.writeText(fullUrl(path));
    toast.success("링크를 복사했어요.");
  };

  const create = async () => {
    setBusy(true);
    try {
      const { cipher, key } = await seal(snapshot);
      const made = await createShare(cipher, days);
      const path = `/s/${made.token}#${key}`;
      const now = new Date().toISOString();
      const saved = edit((b, at) =>
        saveShare(
          b,
          {
            id: newId(),
            customerId: customer.id,
            serverId: made.id,
            createdAt: now,
            approvedAt: now,
            expiresAt: made.expiresAt,
            path,
            snapshot,
          },
          at,
        ),
      );
      // 장부에 못 남기면 주소를 잃어버린 링크가 서버에 남는다 — 바로 폐기한다.
      if (!saved) return void revokeShare(made.id).catch(() => {});
      setApproved(false);
      await queryClient.invalidateQueries({ queryKey: SHARES_KEY });
      await copy(path);
    } catch {
      toast.error("링크를 만들지 못했어요. 잠시 뒤 다시 해 주세요.");
    } finally {
      setBusy(false);
    }
  };

  const reissue = async (share: Share) => {
    try {
      const { token } = await reissueShare(share.serverId);
      const path = `/s/${token}#${share.path!.split("#")[1]}`;
      edit((b, at) => saveShare(b, { ...share, path }, at));
      await copy(path);
    } catch {
      toast.error("다시 발급하지 못했어요.");
    }
  };

  const revoke = async (share: Share) => {
    try {
      await revokeShare(share.serverId);
      edit((b, at) =>
        saveShare(
          b,
          { ...share, path: undefined, revokedAt: new Date().toISOString() },
          at,
        ),
      );
      await queryClient.invalidateQueries({ queryKey: SHARES_KEY });
    } catch {
      toast.error("폐기하지 못했어요.");
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-caption1-r text-body">
        이름·계약·보장 합계·담당자 정보만 담아 고객에게 보내요. 연락처·메모·병력
        확인 기록은 들어가지 않아요. 내용은 이 기기에서 암호화해 올리고, 서버는
        읽을 수 없어요.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <label
            key={f.key}
            className="text-b4-m text-body flex flex-col gap-1"
          >
            {f.label}
            <Input
              placeholder={f.hint}
              value={planner[f.key]}
              onChange={(e) =>
                setPlanner({ ...planner, [f.key]: e.target.value })
              }
            />
          </label>
        ))}
        <label className="text-b4-m text-body flex flex-col gap-1">
          링크 유효 기간
          <Select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          >
            {[7, 14, 30, 90].map((d) => (
              <option key={d} value={d}>
                {d}일
              </option>
            ))}
          </Select>
        </label>
      </div>

      <details className="rounded-xl bg-gray-50 p-3">
        <summary className="text-b4-m text-title cursor-pointer">
          고객이 볼 화면 미리보기
        </summary>
        <div className="mt-3">
          <ShareView snapshot={snapshot} />
        </div>
      </details>

      {ready ? null : (
        <p className="text-caption1-m text-danger-600">
          {snapshot.contracts.length
            ? "담당자 정보와 준법감시필 번호·유효기간을 모두 채워야 링크를 만들 수 있어요."
            : "유지 중이거나 가입 예정인 계약이 있어야 링크를 만들 수 있어요."}
        </p>
      )}
      <label className="text-b4-m text-body flex items-center gap-2">
        <input
          type="checkbox"
          checked={approved}
          disabled={!ready}
          onChange={(e) => setApproved(e.target.checked)}
        />
        미리보기 내용을 확인했고, 이대로 고객에게 보내요.
      </label>
      <Button
        size="lg"
        className="self-start"
        disabled={!ready || !approved || busy}
        onClick={() => void create()}
      >
        링크 만들고 복사
      </Button>

      {mine.length ? (
        <ul className="flex flex-col divide-y divide-gray-200 border-t border-gray-200">
          {mine.map((s) => {
            const status = shareStatus(
              s,
              metas?.find((m) => m.id === s.serverId),
            );
            const live = !!s.path && status !== "폐기" && status !== "만료";
            return (
              <li key={s.id} className="flex items-center gap-2 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-b4-m text-title truncate">
                    {s.createdAt.slice(0, 10)} 보냄 · {status}
                  </p>
                  <p className="text-caption1-m truncate text-gray-600">
                    {s.expiresAt.slice(0, 10)} 까지
                  </p>
                </div>
                {live ? (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      variant="grayLine"
                      size="md"
                      onClick={() => void copy(s.path!)}
                    >
                      복사
                    </Button>
                    <Button
                      variant="grayLine"
                      size="md"
                      className={cn("hidden sm:inline-flex")}
                      onClick={() => void reissue(s)}
                    >
                      주소 바꾸기
                    </Button>
                    <DeleteButton
                      label={`${s.createdAt.slice(0, 10)} 링크 폐기`}
                      onConfirm={() => void revoke(s)}
                    />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
