"use client";

import { todayKst } from "@insurance/domain/dates";
import { parseDelimited } from "@insurance/domain/tabular";
import {
  type BuildResult,
  buildPack,
  type PackSource,
  packTemplateCsv,
  samplePack,
  type UwPack,
} from "@insurance/domain/uw";
import { Button, Input, toast } from "@insurance/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";

import { uwApi } from "@/features/uw/api";

const KEY = ["admin", "uw-pack"] as const;

function download(name: string, content: string) {
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export default function UwPackPage() {
  const queryClient = useQueryClient();
  const { data: current, isLoading } = useQuery({
    queryKey: KEY,
    queryFn: uwApi.meta,
  });
  const upload = useMutation({
    mutationFn: (pack: UwPack) => uwApi.upload(pack),
    onSuccess: () => {
      toast.success("상품 자료를 올렸어요. 구독자 앱에 바로 반영돼요.");
      setBuilt(null);
      setSources([]);
      return queryClient.invalidateQueries({ queryKey: KEY });
    },
  });

  const fileRef = useRef<HTMLInputElement>(null);
  const [meta, setMeta] = useState({
    month: todayKst().slice(0, 7),
    title: "",
    source: "",
  });
  const [sources, setSources] = useState<PackSource[]>([]);
  const [built, setBuilt] = useState<BuildResult | null>(null);

  const rebuild = (nextSources: PackSource[], nextMeta = meta) => {
    setSources(nextSources);
    setBuilt(nextSources.length ? buildPack(nextMeta, nextSources) : null);
  };

  const onFiles = async (files: FileList) => {
    const added: PackSource[] = [];
    for (const file of Array.from(files)) {
      added.push({ name: file.name, rows: parseDelimited(await file.text()) });
    }
    rebuild([
      ...sources.filter((s) => !added.some((a) => a.name === s.name)),
      ...added,
    ]);
  };

  const setMetaField = (patch: Partial<typeof meta>) => {
    const next = { ...meta, ...patch };
    setMeta(next);
    if (sources.length) setBuilt(buildPack(next, sources));
  };

  return (
    <section className="max-w-section-lg flex flex-col gap-4">
      <h1 className="text-h4 text-title">상품 자료(가입 가능 상품)</h1>
      <p className="text-b3-r text-body">
        매월 보험사별 상품표(CSV)를 올리면 하나로 합쳐 검사한 뒤 구독자 앱에
        배포해요. 이용 중인 구독자만 받을 수 있고, 공개 주소에는 올라가지
        않아요.
      </p>

      <div className="rounded-md bg-white p-5 shadow-xs">
        <p className="text-b4-m text-gray-600">지금 배포 중</p>
        <p className="text-b2-m text-title">
          {isLoading
            ? "불러오는 중…"
            : current
              ? `${current.title || `${current.month} 상품 자료`} · 기준월 ${current.month} · 상품 ${current.productCount}개`
              : "아직 올린 자료가 없어요."}
        </p>
        {current ? (
          <p className="text-caption1-m text-gray-600">
            {new Date(current.uploadedAt).toLocaleString("ko-KR", {
              timeZone: "Asia/Seoul",
            })}{" "}
            · {current.uploadedBy}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-4 rounded-md bg-white p-5 shadow-xs">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-caption1-m text-body flex flex-col gap-1">
            기준월
            <Input
              type="month"
              value={meta.month}
              onChange={(e) => setMetaField({ month: e.target.value })}
            />
          </label>
          <label className="text-caption1-m text-body flex flex-col gap-1">
            제목
            <Input
              placeholder="12월 상품표"
              value={meta.title}
              onChange={(e) => setMetaField({ title: e.target.value })}
            />
          </label>
          <label className="text-caption1-m text-body flex flex-col gap-1">
            출처
            <Input
              placeholder="보험사별 12월 자료"
              value={meta.source}
              onChange={(e) => setMetaField({ source: e.target.value })}
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="lg" onClick={() => fileRef.current?.click()}>
            보험사별 CSV 추가
          </Button>
          <Button
            variant="grayLine"
            size="lg"
            onClick={() => download("상품표_양식.csv", packTemplateCsv())}
          >
            양식 내려받기
          </Button>
          {sources.length ? (
            <Button variant="grayLine" size="lg" onClick={() => rebuild([])}>
              비우기
            </Button>
          ) : null}
          <input
            ref={fileRef}
            type="file"
            aria-label="보험사별 상품표 CSV"
            accept=".csv,text/csv"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) void onFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {built ? (
          <div className="flex flex-col gap-2">
            <ul className="flex flex-col gap-1">
              {built.counts.map((c) => (
                <li key={c.file} className="text-b4-m text-body">
                  {c.file} — 상품 {c.products}개
                </li>
              ))}
            </ul>
            {built.errors.length ? (
              <ul
                role="alert"
                className="bg-danger-50 flex flex-col gap-1 rounded-md p-3"
              >
                <li className="text-b4-b text-danger-600">
                  오류 {built.errors.length}건 — 고친 뒤 다시 추가해 주세요.
                  오류가 있으면 올릴 수 없어요.
                </li>
                {built.errors.map((e, i) => (
                  <li key={i} className="text-b4-r text-body">
                    {e.file ? `${e.file}${e.row ? ` ${e.row}행` : ""} — ` : ""}
                    {e.message}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-b4-m text-success-800">
                검사 통과 — 상품 {built.pack?.products.length}개를 올릴 수
                있어요.
              </p>
            )}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button
            size="lg"
            disabled={!built?.pack || upload.isPending}
            onClick={() => built?.pack && upload.mutate(built.pack)}
          >
            올리기
          </Button>
          <Button
            variant="primaryLine"
            size="lg"
            disabled={upload.isPending}
            onClick={() => upload.mutate(samplePack(meta.month))}
          >
            예시 자료 올리기(가상 보험사)
          </Button>
        </div>
        <p className="text-caption1-r text-disabled">
          예시 자료는 화면 확인용이에요. 보험사·상품·보험료가 모두 가상이고,
          앱에 “예시 자료”라고 표시돼요.
        </p>
      </div>
    </section>
  );
}
