"use client";

import { todayKst } from "@insurance/domain/dates";
import {
  analyze,
  buildConfirmMessageFromResult,
  type DisclosureResult,
  type Judgement,
  type MessageTone,
  type ParseResult,
  STANDARD_DISCLAIMER,
  tableFromPdf,
} from "@insurance/domain/disclosure";
import {
  Button,
  cn,
  GooeyNav,
  Input,
  inputVariants,
  PasswordInput,
  toast,
} from "@insurance/ui";
import { useRef, useState } from "react";

import { recordConsent } from "@/features/book/actions";
import type { Customer } from "@/features/book/book";
import { edit } from "@/features/book/useBook";
import { PdfPasswordError, readPdfPages } from "../hiraPdf";
import { CONSENT_LABEL, DUTY_NOTICE } from "../notice";
import { ProductList } from "./productList";

const TONES: { tone: MessageTone; label: string }[] = [
  { tone: "polite", label: "정중형" },
  { tone: "friendly", label: "친근형" },
  { tone: "brief", label: "간결형" },
];

const Card = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <section className="flex flex-col gap-3 rounded-2xl bg-white p-6 shadow-xs">
    <h2 className="text-h5 text-title">{title}</h2>
    {children}
  </section>
);

/** 판정 칩 — 색만으로 구분하지 않도록 글자를 함께 쓴다. "해당"만 강조하고, 나머지는 회색 "확인 필요" 계열. */
function Chip({ j }: { j?: Judgement }) {
  if (!j)
    return <span className="text-caption1-m text-disabled">묻지 않음</span>;
  return (
    <span
      className={cn(
        "text-ele3-b rounded-sm px-2 py-0.5 whitespace-nowrap",
        j.status === "HIT"
          ? "bg-warning-50 text-warning-900"
          : "bg-gray-100 text-gray-700",
      )}
    >
      {j.badgeText}
    </span>
  );
}

function Matrix({ result }: { result: DisclosureResult }) {
  const g = result.general;
  const s = result.simplified;
  const rows: {
    label: string;
    general?: Judgement;
    simplified?: Judgement;
    note?: string;
  }[] = [
    { label: "3개월 이내 진찰·검사·투약", general: g.m3 },
    {
      label: "3개월 이내 입원·수술·추가검사 소견",
      simplified: s["3-5-5"].questions.q3m,
    },
    { label: "1년 이내 추가검사·재검사", general: g.y1 },
    { label: "5년 이내 입원", general: g.y5.categories.inpatient },
    { label: "5년 이내 수술(제왕절개 포함)", general: g.y5.categories.surgery },
    {
      label: "5년 이내 계속 7일 이상 치료",
      general: g.y5.categories.treatment7d,
      note: g.y5.categories.treatment7d.reviewNote,
    },
    {
      label: "5년 이내 계속 30일 이상 투약",
      general: g.y5.categories.medication30d,
      note: g.y5.categories.medication30d.reviewNote,
    },
    {
      label: "5년 이내 10대 중대질병",
      general: g.y5.categories.critical,
      simplified: s["3-5-5"].questions.qCritical,
    },
    {
      label: "2년 이내 입원·수술 (3·2·5)",
      simplified: s["3-2-5"].questions.qAdmission,
    },
    {
      label: "5년 이내 입원·수술 (3·5·5)",
      simplified: s["3-5-5"].questions.qAdmission,
    },
    {
      label: "10년 이내 입원·수술 (3·10·5)",
      simplified: s["3-10-5"].questions.qAdmission,
    },
  ];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px]">
        <thead>
          <tr className="text-caption1-m text-gray-600">
            <th scope="col" className="py-2 text-left">
              질문
            </th>
            <th scope="col" className="py-2 text-left">
              일반고지
            </th>
            <th scope="col" className="py-2 text-left">
              간편고지
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-200">
          {rows.map((r) => (
            <tr key={r.label}>
              <th
                scope="row"
                className="text-b4-m text-body py-2 pr-3 text-left"
              >
                {r.label}
                {r.note ? (
                  <span className="text-caption1-r block text-gray-600">
                    {r.note}
                  </span>
                ) : null}
              </th>
              <td className="py-2 pr-3">
                <Chip j={r.general} />
              </td>
              <td className="py-2">
                <Chip j={r.simplified} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function MessageCard({
  result,
  customerName,
  plannerName,
}: {
  result: DisclosureResult;
  customerName: string;
  plannerName: string;
}) {
  const [tone, setTone] = useState(0);
  const [names, setNames] = useState({
    customer: customerName,
    planner: plannerName,
  });
  const message = buildConfirmMessageFromResult(result, {
    tone: TONES[tone]!.tone,
    customerName: names.customer,
    plannerName: names.planner,
  });
  const empty = message.warnings.some((w) => w.code === "MESSAGE_NO_ITEM");

  const copy = async () => {
    try {
      // 고정 안내문은 빼거나 줄이지 않고 항상 같이 복사한다.
      await navigator.clipboard.writeText(
        `${message.text}\n\n${STANDARD_DISCLAIMER}`,
      );
      toast.success("문안을 복사했어요.");
    } catch {
      toast.error("복사하지 못했어요.");
    }
  };

  return (
    <Card title="고객 확인 문안">
      <p className="text-b4-r text-body rounded-xl bg-gray-50 p-3">
        {STANDARD_DISCLAIMER}
      </p>
      {empty ? (
        <p className="text-b3-r text-disabled">
          고객에게 확인을 요청할 항목(입원·수술·중대질병)이 없어요.
        </p>
      ) : (
        <>
          <GooeyNav
            items={TONES.map((t) => t.label)}
            value={tone}
            onChange={setTone}
            size="sm"
            aria-label="말투"
            className="self-start"
          />
          <div className="grid gap-2 sm:grid-cols-2">
            <Input
              aria-label="고객명"
              placeholder="고객명"
              value={names.customer}
              onChange={(e) => setNames({ ...names, customer: e.target.value })}
            />
            <Input
              aria-label="설계사명"
              placeholder="설계사명"
              value={names.planner}
              onChange={(e) => setNames({ ...names, planner: e.target.value })}
            />
          </div>
          <p className="text-b3-r text-title rounded-xl border border-gray-300 p-3 whitespace-pre-wrap">
            {message.text}
          </p>
          {message.warnings.map((w) => (
            <p key={w.code} role="alert" className="text-b4-m text-danger-600">
              {w.message}
            </p>
          ))}
          <Button
            size="lg"
            className="self-start"
            onClick={() => void copy()}
            disabled={message.missingPlaceholders.length > 0}
          >
            문안 복사
          </Button>
          <p className="text-caption1-r text-disabled">
            확인 요청만 담아요. 진단을 단정하거나 가입 가능 여부를 말하지
            않아요. 발송은 직접 하세요.
          </p>
        </>
      )}
    </Card>
  );
}

/**
 * 고지의무 자동 정리 + 가입 가능 상품.
 * 진료 기록은 이 화면의 메모리에만 있다 — 서버로 보내지 않고, 장부·브라우저 저장소에도 남기지 않는다.
 */
export function DisclosureScreen({
  customer,
  plannerName,
}: {
  customer?: Customer;
  plannerName: string;
}) {
  const [text, setText] = useState("");
  const [done, setDone] = useState<{
    parse: ParseResult;
    result: DisclosureResult;
  } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // PDF 에서 읽은 줄(여러 파일을 합친다)과, 비밀번호를 기다리는 PDF. 비밀번호는 열고 나면 바로 지운다.
  const [pdfRows, setPdfRows] = useState<Record<string, string>[]>([]);
  const [locked, setLocked] = useState<File[]>([]);
  // 동의 확인(G-12) — 체크 전에는 기록을 넣거나 정리할 수 없다. 화면을 열 때마다 다시 확인한다.
  const [consented, setConsented] = useState(false);
  const [password, setPassword] = useState("");
  const asOfDate = todayKst();

  const run = (input: string) => {
    if (!input.trim())
      return toast.warning("심평원에서 내려받은 표를 붙여넣어 주세요.");
    setDone(analyze(input, { asOfDate }));
  };

  const loadPdfs = async (files: File[], pw?: string) => {
    let rows = pdfRows;
    let waiting: File[] = [];
    for (const [i, file] of files.entries()) {
      try {
        const table = tableFromPdf(await readPdfPages(file, pw));
        if (!table) {
          toast.error(
            `${file.name}: 표를 찾지 못했어요. 심평원에서 받은 PDF 인지 확인해 주세요.`,
          );
          continue;
        }
        rows = rows.concat(
          table.rows.map((r) =>
            Object.fromEntries(table.headers.map((h, j) => [h, r[j] ?? ""])),
          ),
        );
      } catch (e) {
        if (e instanceof PdfPasswordError) {
          waiting = files.slice(i);
          if (pw) toast.error("비밀번호가 맞지 않아요.");
          break;
        }
        toast.error(`${file.name}: PDF 를 읽지 못했어요.`);
      }
    }
    setLocked(waiting);
    if (!waiting.length) setPassword("");
    setPdfRows(rows);
    if (rows.length) setDone(analyze(rows, { asOfDate }));
  };

  const result = done?.result;
  const g = result?.general;

  return (
    <div className="flex flex-col gap-4">
      <Card
        title={
          customer ? `${customer.name} 님 병력 확인` : "고지의무 자동 정리"
        }
      >
        <p className="text-caption1-r text-body">
          심평원 「내 진료정보 열람」·「내가 먹는 약」에서 받은 표(CSV·엑셀에서
          복사한 내용)를 넣거나, 내려받은 PDF 를 그대로 불러오세요(여러 개
          가능). 입력 내용은 이 기기에서만 처리되고 서버로 보내지 않아요. 저장도
          하지 않아 화면을 벗어나면 사라져요.
        </p>
        <label className="text-b4-m text-title flex items-start gap-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={consented}
            onChange={(e) => {
              // 고객 화면에서 열었으면 확인한 시각을 장부에 남긴다. 장부에 못 남기면 체크도 안 된다.
              if (
                e.target.checked &&
                customer &&
                !edit((b, now) => recordConsent(b, customer.id, now))
              )
                return;
              setConsented(e.target.checked);
            }}
          />
          {CONSENT_LABEL}
        </label>
        <textarea
          disabled={!consented}
          aria-label="심평원 진료 기록"
          placeholder="진료시작일, 병·의원(약국), 입원/외래, 주상병코드, 상병명 …"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className={inputVariants({
            className: "text-b4-r h-36 resize-y py-2",
          })}
        />
        <div className="flex flex-wrap gap-2">
          <Button size="lg" disabled={!consented} onClick={() => run(text)}>
            정리하기
          </Button>
          <Button
            variant="grayLine"
            size="lg"
            disabled={!consented}
            onClick={() => fileRef.current?.click()}
          >
            파일에서 불러오기
          </Button>
          <Button
            variant="grayLine"
            size="lg"
            onClick={() => {
              setText("");
              setDone(null);
              setPdfRows([]);
              setLocked([]);
              setPassword("");
            }}
          >
            지우기
          </Button>
          <input
            ref={fileRef}
            type="file"
            aria-label="심평원 파일"
            accept=".pdf,.csv,.txt,.tsv,application/pdf,text/csv,text/plain"
            multiple
            hidden
            disabled={!consented}
            onChange={async (e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              const pdfs = files.filter((f) => /\.pdf$/i.test(f.name));
              if (pdfs.length) return loadPdfs(pdfs);
              const file = files[0];
              if (!file) return;
              const content = await file.text();
              setText(content);
              run(content);
            }}
          />
        </div>
        <p className="text-caption1-r text-body rounded-xl bg-gray-50 p-3">
          {DUTY_NOTICE}
        </p>
        {locked.length ? (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void loadPdfs(locked, password);
            }}
          >
            <PasswordInput
              aria-label="PDF 비밀번호"
              placeholder="PDF 비밀번호"
              className="w-56"
              value={password}
              onChange={setPassword}
            />
            <Button type="submit" size="lg" disabled={!password}>
              열기
            </Button>
            <p className="text-caption1-r text-body w-full">
              {locked[0]!.name} 은 비밀번호가 걸려 있어요. 비밀번호는 이
              기기에서 파일을 여는 데만 쓰고 저장하지 않아요.
            </p>
          </form>
        ) : null}
        {pdfRows.length ? (
          <p className="text-caption1-m text-body">
            PDF 에서 {pdfRows.length}줄을 읽었어요. 파일을 더 불러오면 합쳐서
            정리해요.
          </p>
        ) : null}
      </Card>

      {done && result && g ? (
        <>
          <Card title="요약">
            <p className="text-b3-m text-title">{result.summary.headline}</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ["3개월", g.m3],
                  ["1년", g.y1],
                  ["5년", g.y5],
                ] as const
              ).map(([label, w]) => (
                <div
                  key={label}
                  className="flex flex-col gap-1 rounded-xl bg-gray-50 p-3"
                >
                  <span className="text-caption1-m text-gray-600">
                    {label} 이내
                  </span>
                  <span className="text-h5 text-title">{w.count}건</span>
                  <Chip j={w} />
                </div>
              ))}
            </div>
            {done.parse.warnings.length || result.warnings.length ? (
              <ul className="bg-warning-50 flex flex-col gap-1 rounded-xl p-3">
                {[...done.parse.warnings, ...result.warnings].map((w, i) => (
                  <li key={`${w.code}:${i}`} className="text-b4-r text-body">
                    {w.message}
                  </li>
                ))}
              </ul>
            ) : null}
            <p className="text-caption1-r text-body">
              {result.dataCoverage.summaryText}
            </p>
          </Card>

          <Card title="고지 항목별 정리">
            <Matrix result={result} />
            <ul className="flex flex-col gap-1">
              {Object.values(result.simplified).map((p) => (
                <li key={p.id} className="text-b4-r text-body">
                  <b className="text-b4-b text-title">간편고지 {p.label}</b> —{" "}
                  {p.verdictText} · 상품별 청약서 문항 확인 필요
                </li>
              ))}
            </ul>
          </Card>

          <Card title="고객에게 확인할 내용">
            <ul className="flex flex-col gap-2">
              {result.customerCheckItems
                .filter((c) => !c.fixed)
                .map((c) => (
                  <li key={c.id} className="text-b4-r text-body">
                    <b className="text-b4-b text-title">{c.title}</b>
                    <br />
                    {c.text}
                  </li>
                ))}
            </ul>
          </Card>

          <MessageCard
            key={customer?.id}
            result={result}
            customerName={customer?.name ?? ""}
            plannerName={plannerName}
          />

          <Card title="가입 가능 상품">
            <ProductList
              records={done.parse.records}
              asOfDate={asOfDate}
              customer={customer}
            />
          </Card>
        </>
      ) : null}
    </div>
  );
}
