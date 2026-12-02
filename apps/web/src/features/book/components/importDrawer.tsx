"use client";

import {
  Button,
  FamilyDrawer,
  FamilyDrawerSecondaryButton,
  FamilyDrawerTitleBar,
  inputVariants,
  toast,
} from "@insurance/ui";
import { useRef, useState } from "react";

import { importBomapp } from "../bomappImport";
import {
  importSheet,
  SHEET_COLUMNS,
  type SheetSummary,
  sheetTemplateCsv,
} from "../sheetImport";
import { parseDelimited } from "@insurance/domain/tabular";
import { edit, newId, useBook } from "../useBook";

function downloadTemplate() {
  const url = URL.createObjectURL(
    new Blob([sheetTemplateCsv()], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "고객계약_양식.csv";
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * 자료 가져오기 — 엑셀로 정리한 자료(.xlsx·.csv 파일, 또는 복사해 붙여넣기)와 보맵 내보내기 파일(.json) 둘 다 받는다.
 * 이 기기에서만 읽는다.
 */
export function ImportDrawer({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const book = useBook();
  const fileRef = useRef<HTMLInputElement>(null);
  const bomappRef = useRef<HTMLInputElement>(null);
  const [pasted, setPasted] = useState("");
  const [result, setResult] = useState<SheetSummary | null>(null);

  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setPasted("");
      setResult(null);
    }
  }

  const run = (rows: unknown[][]) => {
    try {
      // 먼저 지금 장부에 대 보고(형식 오류면 여기서 멈춤), 같은 자료를 장부에 반영한다.
      const { summary } = importSheet(
        book,
        rows,
        new Date().toISOString(),
        newId,
      );
      edit((b, now) => importSheet(b, rows, now, newId).book);
      setResult(summary);
      toast.success(
        `고객 ${summary.customers}명 · 계약 ${summary.contracts}건 · 담보 ${summary.coverages}개를 가져왔어요.`,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "자료를 읽지 못했어요.");
    }
  };

  const onFile = async (file: File) => {
    try {
      if (/\.xlsx$/i.test(file.name)) {
        // 파일을 올릴 때만 xlsx 읽기 도구를 불러온다.
        const { readSheet } = await import("read-excel-file/browser");
        run(await readSheet(file));
      } else {
        run(parseDelimited(await file.text()));
      }
    } catch {
      toast.error(
        "파일을 읽지 못했어요. .xlsx 나 .csv 파일인지 확인해 주세요.",
      );
    }
  };

  const onBomappFile = async (file: File) => {
    try {
      const json: unknown = JSON.parse(await file.text());
      const { summary } = importBomapp(book, json, new Date().toISOString());
      edit((b, now) => importBomapp(b, json, now).book);
      setResult({ ...summary, skipped: [] });
      toast.success(
        `보맵에서 고객 ${summary.customers}명 · 계약 ${summary.contracts}건을 가져왔어요.`,
      );
    } catch (e) {
      toast.error(
        e instanceof Error && !(e instanceof SyntaxError)
          ? e.message
          : "보맵 파일을 읽지 못했어요.",
      );
    }
  };

  return (
    <FamilyDrawer
      open={open}
      onOpenChange={onOpenChange}
      view={result ? "result" : "form"}
      title="자료 가져오기"
    >
      {result ? (
        <div className="flex flex-col gap-3">
          <FamilyDrawerTitleBar>가져오기 결과</FamilyDrawerTitleBar>
          <p className="text-b3-m text-title">
            고객 {result.customers}명 · 계약 {result.contracts}건 · 담보{" "}
            {result.coverages}개
          </p>
          {result.skipped.length ? (
            <div
              className="bg-warning-50 flex max-h-[30dvh] flex-col gap-1 overflow-y-auto rounded-xl p-3"
              data-vaul-no-drag=""
            >
              <p className="text-b4-b text-warning-900">
                건너뛴 행 {result.skipped.length}개
              </p>
              {result.skipped.map((s) => (
                <p key={s.row} className="text-caption1-m text-body">
                  {s.row}행 — {s.reason}
                </p>
              ))}
            </div>
          ) : null}
          <FamilyDrawerSecondaryButton
            variant="primary"
            onClick={() => onOpenChange(false)}
          >
            확인
          </FamilyDrawerSecondaryButton>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <FamilyDrawerTitleBar>자료 가져오기</FamilyDrawerTitleBar>
          <p className="text-caption1-r text-body">
            엑셀은 담보 한 줄에 한 행으로 정리해 주세요. 첫 줄은 머리글(
            {SHEET_COLUMNS.slice(0, 6).join("·")} …)이에요. 보맵은 내보낸
            파일(.json)을 그대로 올리면 돼요. 같은 고객·계약은 하나로 묶고, 다시
            가져와도 늘어나지 않아요. 파일은 이 기기에서만 읽어요.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <Button size="lg" onClick={() => fileRef.current?.click()}>
              엑셀·CSV 파일
            </Button>
            <Button
              variant="primaryLine"
              size="lg"
              onClick={() => bomappRef.current?.click()}
            >
              보맵 파일
            </Button>
          </div>
          <Button variant="grayLine" size="md" onClick={downloadTemplate}>
            엑셀 양식 내려받기
          </Button>
          <input
            ref={bomappRef}
            type="file"
            aria-label="보맵 내보내기 파일"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onBomappFile(file);
              e.target.value = "";
            }}
          />
          <input
            ref={fileRef}
            type="file"
            aria-label="엑셀 또는 CSV 파일"
            accept=".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onFile(file);
              e.target.value = "";
            }}
          />
          <textarea
            aria-label="엑셀에서 복사한 내용"
            placeholder="또는 엑셀에서 머리글까지 복사해 여기에 붙여넣으세요"
            value={pasted}
            onChange={(e) => setPasted(e.target.value)}
            data-vaul-no-drag=""
            className={inputVariants({
              className: "text-b4-r h-28 resize-none py-2",
            })}
          />
          <FamilyDrawerSecondaryButton
            onClick={() => pasted.trim() && run(parseDelimited(pasted))}
          >
            붙여넣은 내용 가져오기
          </FamilyDrawerSecondaryButton>
        </div>
      )}
    </FamilyDrawer>
  );
}
