"use client";

import {
  Button,
  DeleteButton,
  FamilyDrawer,
  FamilyDrawerSecondaryButton,
  FamilyDrawerTitleBar,
  Input,
  Select,
} from "@insurance/ui";
import { useState } from "react";

import { type ContractInput, saveContract } from "../actions";
import { categoryOf, formatWon } from "../analysis";
import type { Contract, ContractStatus, Coverage } from "../book";
import {
  categorize,
  classDetailPreset,
  COVERAGE_CATEGORIES,
  type CoverageCategory,
} from "../coverageCategory";
import { edit, newId } from "../useBook";
import { Field } from "./customerForm";

const STATUSES: ContractStatus[] = ["유지", "가입 예정", "만기", "해지"];

type View = "main" | "coverages" | "coverage";

// 금액은 만원 단위로 받는다(소수 가능: 0.5 = 5,000원).
const toWon = (man: string) => Math.round(Number(man || 0) * 10_000);
const toMan = (won: number) => (won ? String(won / 10_000) : "");

const CategorySelect = ({
  value,
  onChange,
  auto,
  label,
}: {
  value: CoverageCategory | "";
  onChange: (v: CoverageCategory | "") => void;
  /** 주면 맨 위에 "자동" 선택지를 둔다. */
  auto?: CoverageCategory;
  label: string;
}) => (
  <Select
    aria-label={label}
    value={value}
    onChange={(e) => onChange(e.target.value as CoverageCategory | "")}
  >
    {auto ? <option value="">자동 ({auto})</option> : null}
    {COVERAGE_CATEGORIES.map((c) => (
      <option key={c}>{c}</option>
    ))}
  </Select>
);

const blank = (customerId: string): ContractInput => ({
  customerId,
  insurer: "",
  productName: "",
  status: "유지",
  monthlyPremium: 0,
  coverages: [],
});

/**
 * 계약 추가·수정 서랍. 계약 정보 ↔ 담보 목록 ↔ 담보 수정 세 화면을 오간다.
 * FamilyDrawer 는 화면(view)이 바뀌면 안쪽을 새로 마운트하므로, 입력 값은 서랍 바깥인 여기서 들고 있는다.
 */
export function ContractDrawer({
  open,
  onOpenChange,
  customerId,
  contract,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  customerId: string;
  contract?: Contract;
}) {
  const [view, setView] = useState<View>("main");
  const [form, setForm] = useState<ContractInput>(
    contract ?? blank(customerId),
  );
  const [draft, setDraft] = useState({ name: "", man: "" });
  // 지금 고치는 담보의 순번(coverage 화면).
  const [target, setTarget] = useState(0);
  const set = (patch: Partial<ContractInput>) => setForm({ ...form, ...patch });

  // 열릴 때마다 폼을 처음 상태로(렌더 중 상태 맞추기 — effect 를 쓰지 않는다).
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setForm(contract ?? blank(customerId));
      setDraft({ name: "", man: "" });
      setView("main");
    }
  }
  const onDone = () => onOpenChange(false);

  // 설계사가 넣거나 고친 담보는 edited 로 표시해, 자료(엑셀·보맵)를 다시 가져와도 덮어쓰지 않게 한다.
  const addCoverage = () => {
    if (!draft.name.trim()) return;
    const coverage: Coverage = {
      name: draft.name.trim(),
      amount: toWon(draft.man),
      edited: true,
    };
    set({ coverages: [...form.coverages, coverage] });
    setDraft({ name: "", man: "" });
  };

  const patchCoverage = (patch: Partial<Coverage>) =>
    set({
      coverages: form.coverages.map((c, i) =>
        i === target ? { ...c, ...patch, edited: true } : c,
      ),
    });

  // 가져온 계약에서 지운 담보는 이름을 적어 두어 다시 가져올 때 되살아나지 않게 한다.
  const removeCoverage = (index: number) => {
    const name = form.coverages[index]!.name;
    set({
      coverages: form.coverages.filter((_, j) => j !== index),
      removedCoverages: form.source
        ? [...new Set([...(form.removedCoverages ?? []), name])]
        : form.removedCoverages,
    });
  };

  const cov = form.coverages[target];
  const details = cov?.details ?? [];
  const patchDetail = (
    index: number,
    patch: Partial<(typeof details)[number]>,
  ) =>
    patchCoverage({
      details: details.map((d, i) => (i === index ? { ...d, ...patch } : d)),
    });

  const submit = () => {
    if (!form.insurer.trim() || !form.productName.trim()) return;
    const id = contract?.id ?? newId();
    edit((b, now) =>
      saveContract(
        b,
        id,
        {
          ...form,
          insurer: form.insurer.trim(),
          productName: form.productName.trim(),
          startDate: form.startDate || undefined,
          maturityDate: form.maturityDate || undefined,
          policyNumber: form.policyNumber?.trim() || undefined,
          holderName: form.holderName?.trim() || undefined,
          insuredName: form.insuredName?.trim() || undefined,
          beneficiaryName: form.beneficiaryName?.trim() || undefined,
          payPeriod: form.payPeriod?.trim() || undefined,
          payCycle: form.payCycle?.trim() || undefined,
        },
        now,
      ),
    );
    onDone();
  };

  const coverageView = cov ? (
    <div className="flex flex-col gap-3">
      <FamilyDrawerTitleBar>담보 수정</FamilyDrawerTitleBar>
      <div
        className="-m-1 flex max-h-[55dvh] flex-col gap-3 overflow-y-auto p-1"
        data-vaul-no-drag=""
      >
        <Field label="이름">
          <Input
            value={cov.name}
            onChange={(e) => patchCoverage({ name: e.target.value })}
          />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="분야">
            <CategorySelect
              label="분야"
              auto={categorize(cov.name)}
              value={cov.category ?? ""}
              onChange={(v) => patchCoverage({ category: v || undefined })}
            />
          </Field>
          <Field label="금액(만원)">
            <Input
              type="number"
              min={0}
              step="any"
              value={toMan(cov.amount)}
              onChange={(e) => patchCoverage({ amount: toWon(e.target.value) })}
            />
          </Field>
        </div>
        <label className="text-b4-m text-body flex items-center gap-2">
          <input
            type="checkbox"
            checked={!!cov.ended}
            onChange={(e) =>
              patchCoverage({ ended: e.target.checked || undefined })
            }
          />
          끝난 담보예요(합계에서 뺌)
        </label>

        <div className="flex flex-col gap-2 rounded-xl bg-gray-50 p-3">
          <p className="text-b4-b text-title">세부 금액</p>
          <p className="text-caption1-r text-body">
            가져온 자료에는 “1종일 때 얼마”처럼 나뉜 금액이 없어요. 증권이나
            약관을 보고 직접 넣으면, 위 금액 대신 이 줄들이 고른 분야의 합계에
            들어가요.
          </p>
          {details.map((d, i) => (
            <div key={i} className="flex flex-col gap-1">
              <div className="grid grid-cols-[4.5rem_1fr_auto] gap-2">
                <Input
                  aria-label={`세부 ${i + 1} 이름`}
                  value={d.label}
                  onChange={(e) => patchDetail(i, { label: e.target.value })}
                />
                <Input
                  aria-label={`세부 ${i + 1} 금액(만원)`}
                  placeholder="만원"
                  type="number"
                  min={0}
                  step="any"
                  value={toMan(d.amount)}
                  onChange={(e) =>
                    patchDetail(i, { amount: toWon(e.target.value) })
                  }
                />
                <Button
                  variant="grayLine"
                  size="lg"
                  aria-label={`세부 ${i + 1} 지우기`}
                  onClick={() =>
                    patchCoverage({
                      details: details.filter((_, j) => j !== i),
                    })
                  }
                >
                  지우기
                </Button>
              </div>
              <CategorySelect
                label={`세부 ${i + 1} 분야`}
                value={d.category}
                onChange={(v) => v && patchDetail(i, { category: v })}
              />
            </div>
          ))}
          <div className="flex gap-2">
            {details.length === 0 ? (
              <Button
                variant="primaryLine"
                size="md"
                onClick={() =>
                  patchCoverage({ details: classDetailPreset(cov.name) })
                }
              >
                종별 칸 만들기
              </Button>
            ) : null}
            <Button
              variant="grayLine"
              size="md"
              onClick={() =>
                patchCoverage({
                  details: [
                    ...details,
                    { label: "", amount: 0, category: categoryOf(cov) },
                  ],
                })
              }
            >
              줄 추가
            </Button>
          </div>
        </div>
      </div>
      <FamilyDrawerSecondaryButton onClick={() => setView("coverages")}>
        담보 목록으로
      </FamilyDrawerSecondaryButton>
    </div>
  ) : null;

  const content =
    view === "coverage" && coverageView ? (
      coverageView
    ) : view === "coverages" ? (
      <div className="flex flex-col gap-3">
        <FamilyDrawerTitleBar>
          담보 {form.coverages.length}개
        </FamilyDrawerTitleBar>
        <ul
          className="-m-1 flex max-h-[40dvh] flex-col gap-2 overflow-y-auto p-1"
          data-vaul-no-drag=""
        >
          {form.coverages.map((c, i) => (
            <li
              key={`${c.name}:${i}`}
              className="flex items-center gap-2 rounded-xl bg-gray-50 px-3 py-2"
            >
              <div className="min-w-0 flex-1">
                <p className="text-b4-m text-title truncate">{c.name}</p>
                <p className="text-caption1-m text-gray-600">
                  {c.details?.length
                    ? c.details
                        .map((d) => `${d.label} ${formatWon(d.amount)}`)
                        .join(" · ")
                    : `${categoryOf(c)} · ${formatWon(c.amount)}`}
                  {c.ended ? " · 끝남" : ""}
                </p>
              </div>
              <Button
                variant="grayLine"
                size="md"
                aria-label={`${c.name} 수정`}
                onClick={() => {
                  setTarget(i);
                  setView("coverage");
                }}
              >
                수정
              </Button>
              <DeleteButton
                label={`${c.name} 삭제`}
                onConfirm={() => removeCoverage(i)}
              />
            </li>
          ))}
        </ul>
        <div className="grid grid-cols-[1fr_6rem] gap-2">
          <Input
            aria-label="담보 이름"
            placeholder="담보 이름"
            value={draft.name}
            onChange={(e) => setDraft({ ...draft, name: e.target.value })}
          />
          <Input
            aria-label="가입금액(만원)"
            placeholder="만원"
            type="number"
            min={0}
            step="any"
            value={draft.man}
            onChange={(e) => setDraft({ ...draft, man: e.target.value })}
          />
        </div>
        <Button
          variant="grayLine"
          size="lg"
          onClick={addCoverage}
          disabled={!draft.name.trim()}
        >
          담보 추가
        </Button>
        <p className="text-caption1-r text-body">
          자료와 다르면 “수정”에서 이름·금액·분야를 고치거나 지울 수 있고,
          자료에 없는 보장은 위에서 새로 넣을 수 있어요.
        </p>
        <FamilyDrawerSecondaryButton
          className="mt-2"
          onClick={() => setView("main")}
        >
          계약 정보로 돌아가기
        </FamilyDrawerSecondaryButton>
      </div>
    ) : (
      <div className="flex flex-col gap-3">
        <FamilyDrawerTitleBar>
          {contract ? "계약 수정" : "계약 추가"}
        </FamilyDrawerTitleBar>
        <div
          className="-m-1 flex max-h-[55dvh] flex-col gap-3 overflow-y-auto p-1"
          data-vaul-no-drag=""
        >
          <Field label="보험사">
            <Input
              value={form.insurer}
              onChange={(e) => set({ insurer: e.target.value })}
            />
          </Field>
          <Field label="상품명">
            <Input
              value={form.productName}
              onChange={(e) => set({ productName: e.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="상태">
              <Select
                value={form.status}
                onChange={(e) =>
                  set({ status: e.target.value as ContractStatus })
                }
              >
                {STATUSES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </Select>
            </Field>
            <Field label="월 보험료(원)">
              <Input
                type="number"
                min={0}
                value={form.monthlyPremium || ""}
                onChange={(e) =>
                  set({ monthlyPremium: Number(e.target.value) })
                }
              />
            </Field>
            <Field label="계약일">
              <Input
                type="date"
                value={form.startDate ?? ""}
                onChange={(e) => set({ startDate: e.target.value })}
              />
            </Field>
            <Field label="만기일">
              <Input
                type="date"
                value={form.maturityDate ?? ""}
                onChange={(e) => set({ maturityDate: e.target.value })}
              />
            </Field>
            <Field label="증권번호">
              <Input
                value={form.policyNumber ?? ""}
                onChange={(e) => set({ policyNumber: e.target.value })}
              />
            </Field>
            <Field label="납입 기간">
              <Input
                placeholder="예: 20년납"
                value={form.payPeriod ?? ""}
                onChange={(e) => set({ payPeriod: e.target.value })}
              />
            </Field>
            <Field label="납입 주기">
              <Input
                placeholder="예: 월납"
                value={form.payCycle ?? ""}
                onChange={(e) => set({ payCycle: e.target.value })}
              />
            </Field>
            <Field label="계약자">
              <Input
                placeholder="본인이면 비움"
                value={form.holderName ?? ""}
                onChange={(e) => set({ holderName: e.target.value })}
              />
            </Field>
            <Field label="피보험자">
              <Input
                placeholder="본인이면 비움"
                value={form.insuredName ?? ""}
                onChange={(e) => set({ insuredName: e.target.value })}
              />
            </Field>
            <Field label="수익자">
              <Input
                value={form.beneficiaryName ?? ""}
                onChange={(e) => set({ beneficiaryName: e.target.value })}
              />
            </Field>
          </div>
        </div>
        <FamilyDrawerSecondaryButton
          className="mt-2"
          onClick={() => setView("coverages")}
        >
          담보 {form.coverages.length}개 편집
        </FamilyDrawerSecondaryButton>
        <FamilyDrawerSecondaryButton variant="primary" onClick={submit}>
          저장
        </FamilyDrawerSecondaryButton>
      </div>
    );

  return (
    <FamilyDrawer
      open={open}
      onOpenChange={onOpenChange}
      view={view}
      title={contract ? "계약 수정" : "계약 추가"}
    >
      {content}
    </FamilyDrawer>
  );
}
