"use client";

import {
  FamilyDrawer,
  FamilyDrawerSecondaryButton,
  FamilyDrawerTitleBar,
  Input,
  Select,
} from "@insurance/ui";
import { useState } from "react";

import { type CustomerInput, saveCustomer } from "../actions";
import type { Customer } from "../book";
import { edit, newId } from "../useBook";

export const Field = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) => (
  <label className="text-caption1-m text-body flex flex-col gap-1">
    {label}
    {children}
  </label>
);

function Form({
  customer,
  onDone,
}: {
  customer?: Customer;
  onDone: (id: string) => void;
}) {
  const [form, setForm] = useState<CustomerInput>({
    name: customer?.name ?? "",
    phone: customer?.phone ?? "",
    birthDate: customer?.birthDate ?? "",
    gender: customer?.gender,
    note: customer?.note ?? "",
  });
  const set = (patch: Partial<CustomerInput>) => setForm({ ...form, ...patch });

  const submit = () => {
    if (!form.name.trim()) return;
    const id = customer?.id ?? newId();
    edit((b, now) =>
      saveCustomer(
        b,
        id,
        {
          ...form,
          phone: form.phone || undefined,
          birthDate: form.birthDate || undefined,
          note: form.note || undefined,
        },
        now,
      ),
    );
    onDone(id);
  };

  return (
    <div className="flex flex-col gap-3">
      <FamilyDrawerTitleBar>
        {customer ? "고객 정보 수정" : "고객 추가"}
      </FamilyDrawerTitleBar>
      <Field label="이름">
        <Input
          autoFocus
          value={form.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </Field>
      <Field label="연락처">
        <Input
          inputMode="tel"
          value={form.phone}
          onChange={(e) => set({ phone: e.target.value })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="생년월일">
          <Input
            type="date"
            value={form.birthDate}
            onChange={(e) => set({ birthDate: e.target.value })}
          />
        </Field>
        <Field label="성별">
          <Select
            value={form.gender ?? ""}
            onChange={(e) =>
              set({
                gender: (e.target.value ||
                  undefined) as CustomerInput["gender"],
              })
            }
          >
            <option value="">선택 안 함</option>
            <option value="M">남</option>
            <option value="F">여</option>
          </Select>
        </Field>
      </div>
      <Field label="참고">
        <Input
          value={form.note}
          onChange={(e) => set({ note: e.target.value })}
        />
      </Field>
      <FamilyDrawerSecondaryButton
        variant="primary"
        className="mt-3"
        onClick={submit}
      >
        저장
      </FamilyDrawerSecondaryButton>
    </div>
  );
}

/** 고객 추가·수정 서랍. 열 때마다 폼을 새로 만든다(key). */
export function CustomerDrawer({
  open,
  onOpenChange,
  customer,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customer?: Customer;
  onSaved?: (id: string) => void;
}) {
  return (
    <FamilyDrawer
      open={open}
      onOpenChange={onOpenChange}
      view="form"
      title={customer ? "고객 정보 수정" : "고객 추가"}
    >
      <Form
        key={`${customer?.id}:${open}`}
        customer={customer}
        onDone={(id) => {
          onOpenChange(false);
          onSaved?.(id);
        }}
      />
    </FamilyDrawer>
  );
}
