"use client";

import { Button, Input } from "@insurance/ui";
import { useState } from "react";

import { useSaveSettings, useSettings } from "@/features/admin/hooks/useAdmin";
import type { Settings } from "@/features/admin/types";

function SettingsForm({ initial }: { initial: Settings }) {
  const save = useSaveSettings();
  const [form, setForm] = useState<Settings>(initial);

  const field = (key: keyof Settings, label: string, type = "text") => (
    <label className="text-b4-m text-body flex flex-col gap-2">
      {label}
      <Input
        type={type}
        value={form[key]}
        onChange={(e) =>
          setForm({
            ...form,
            [key]: type === "number" ? Number(e.target.value) : e.target.value,
          })
        }
      />
    </label>
  );

  return (
    <form
      className="flex flex-col gap-4 rounded-md bg-white p-6 shadow-xs"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate(form);
      }}
    >
      {field("bankAccount", "입금 계좌")}
      {field("contact", "문의처")}
      {field("monthlyPrice", "월 금액(원)", "number")}
      <Button
        type="submit"
        size="lg"
        className="self-start"
        disabled={save.isPending}
      >
        저장
      </Button>
    </form>
  );
}

export default function SettingsPage() {
  const { data } = useSettings();

  return (
    <section className="max-w-section-lg flex flex-col gap-4">
      <h1 className="text-h4 text-title">입금 안내 설정</h1>
      <p className="text-b3-r text-body">
        설계사의 이용 기한이 끝나면 앱 상단 안내에 이 내용이 보여요.
      </p>
      {data ? (
        <SettingsForm initial={data} />
      ) : (
        <p className="text-b3-r text-disabled">불러오는 중…</p>
      )}
    </section>
  );
}
