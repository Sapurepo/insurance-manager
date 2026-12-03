import { uwPackSchema } from "@insurance/domain/uw";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  within,
} from "@testing-library/react";

import { saveCustomer } from "@/features/book/actions";
import { type Book, emptyBook } from "@/features/book/book";
import {
  connectDrive,
  resetBookStore,
  setWritable,
  useBookState,
} from "@/features/book/store";
import type { BookFile } from "@/features/book/sync";
import { DisclosureScreen } from "./components/disclosureScreen";

const drive = vi.hoisted(() => ({ text: null as string | null, version: 1 }));
vi.mock("@/features/book/googleToken", () => ({
  requestDriveToken: vi.fn(async () => ({
    value: "t",
    expiresAt: Date.now() + 3600_000,
  })),
}));
vi.mock("@/features/book/driveFiles", async (orig) => ({
  ...(await orig<typeof import("@/features/book/driveFiles")>()),
  createBookFile: (): BookFile => ({
    read: async () => ({ text: drive.text, version: String(drive.version) }),
    version: async () => String(drive.version),
    write: async (text) => {
      drive.text = text;
      return String(++drive.version);
    },
    backupDaily: async () => {},
  }),
}));

const pack = uwPackSchema.parse({
  schema: "uw-pack/1",
  month: "2020-01",
  title: "예시 상품표",
  sample: true,
  products: [
    {
      insurer: "가상손보",
      name: "간편 325",
      uw: "간편 3.2.5",
      coverages: ["일반암 진단비=3000"],
      price: { monthly: 50000 },
    },
    { insurer: "가상손보", name: "간편 355", uw: "간편 3.5.5" },
    { insurer: "가상생명", name: "여성 전용", uw: "간편 3.2.5", gender: "F" },
  ],
});
const packState = vi.hoisted(() => ({
  value: null as unknown,
  reason: null as string | null,
}));
vi.mock("./usePack", () => ({
  usePack: () => ({
    pack: packState.value,
    loading: false,
    reason: packState.reason,
  }),
}));

// 오늘 기준으로 날짜를 만든다(엔진은 오늘을 기준일로 쓴다).
const daysAgo = (n: number) =>
  new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
const CSV = () =>
  [
    "진료시작일,병·의원(약국),입원/외래,주상병코드,상병명,진료종료일,환자명",
    `${daysAgo(40)},테스트의원,외래,J20.9,급성기관지염,,고객A`,
    `${daysAgo(1200)},테스트병원,입원,J18.9,폐렴,${daysAgo(1191)},고객A`,
  ].join("\n");

function Host() {
  const book = useBookState().book!;
  return <DisclosureScreen customer={book.customers.c1} plannerName="홍길동" />;
}

beforeEach(async () => {
  resetBookStore();
  packState.value = pack;
  packState.reason = null;
  drive.text = JSON.stringify(
    saveCustomer(
      emptyBook(),
      "c1",
      { name: "김가나", birthDate: "1985-03-04", gender: "M" },
      "2026-01-01T00:00:00Z",
    ),
  );
  drive.version = 1;
  setWritable(true);
  await act(() => connectDrive("client", "p@example.com"));
});

const consent = () => fireEvent.click(screen.getByRole("checkbox"));

const analyzeCsv = () => {
  consent();
  fireEvent.change(screen.getByLabelText("심평원 진료 기록"), {
    target: { value: CSV() },
  });
  fireEvent.click(screen.getByRole("button", { name: "정리하기" }));
};

describe("고지의무 화면", () => {
  it("동의 확인 전에는 기록을 넣을 수 없고, 확인한 시각이 장부에 쌓인다 (G-12, G-14)", () => {
    render(<Host />);
    const book = () => renderHook(() => useBookState()).result.current.book!;
    expect(screen.getByRole("button", { name: "정리하기" })).toBeDisabled();
    expect(screen.getByLabelText("심평원 진료 기록")).toBeDisabled();
    expect(screen.getByLabelText("심평원 파일")).toBeDisabled();
    expect(book().customers.c1!.consentLog).toBeUndefined();

    consent();
    expect(screen.getByRole("button", { name: "정리하기" })).toBeEnabled();
    expect(book().customers.c1!.consentLog).toHaveLength(1);
    // 풀었다 다시 체크하면 기록이 지워지지 않고 하나 더 쌓인다.
    consent();
    consent();
    expect(book().customers.c1!.consentLog).toHaveLength(2);
    expect(
      screen.getByText(/법적 고지의무·통지의무가 이행되지 않아요/),
    ).toBeInTheDocument();
  });

  it("기록을 넣으면 일반·간편고지를 정리하고, 환자명은 화면에 나오지 않는다", () => {
    render(<Host />);
    analyzeCsv();
    expect(screen.getByText(/일반고지 3개월·5년 해당/)).toBeInTheDocument();
    const row = screen.getByRole("row", { name: /5년 이내 입원 / });
    expect(within(row).getByText("해당")).toBeInTheDocument();
    // 0건은 "없음"이 아니라 확인 필요로 보인다
    expect(
      screen.getAllByText("조회자료 없음 · 확인 필요").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText(/상품별 청약서 문항 확인 필요/)).toHaveLength(3);
    // 붙여넣은 입력창 말고, 정리한 결과 어디에도 환자명이 나오지 않는다(개인식별 열은 읽지 않고 버림).
    expect(
      screen.queryAllByText(/고객A/).filter((el) => el.tagName !== "TEXTAREA"),
    ).toHaveLength(0);
    expect(
      screen.getByText(/자동정리 결과나 설계사에게 구두로 알린 내용은/),
    ).toBeInTheDocument();
  });

  it("가입 가능 상품 — 상품마다 판정하고, 성별이 안 맞는 상품과 고지 해당은 접어 둔다", () => {
    render(<Host />);
    analyzeCsv();
    // 3년여 전 입원: 3.2.5 는 통과(외래 진찰만 있어 확인 필요), 3.5.5 는 고지 해당
    expect(screen.getByText("가상손보 간편 325")).toBeInTheDocument();
    expect(screen.queryByText("가상손보 간편 355")).not.toBeInTheDocument();
    expect(screen.getByText(/예시 자료/)).toBeInTheDocument();
    expect(screen.getByText(/개월 지난 자료예요/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", {
        name: /고지 해당·대상 밖·숨긴 상품 2개도 보기/,
      }),
    );
    expect(screen.getByText("가상손보 간편 355")).toBeInTheDocument();
    expect(screen.getByText("가상생명 여성 전용")).toBeInTheDocument();
  });

  it("제안에 추가하면 가입 예정 계약이 생기고, 병력 확인 기록에는 개수만 남는다(병명·코드 없음)", () => {
    render(<Host />);
    analyzeCsv();
    fireEvent.click(screen.getByRole("button", { name: "제안에 추가" }));
    const saved = JSON.stringify(readBook());
    const contract = Object.values(readBook().contracts)[0]!;
    expect(contract).toMatchObject({
      status: "가입 예정",
      insurer: "가상손보",
      monthlyPremium: 50_000,
    });
    expect(contract.coverages).toEqual([
      { name: "일반암 진단비", amount: 30_000_000 },
    ]);
    expect(readBook().customers.c1!.uwCheck).toMatchObject({
      month: "2020-01",
      review: 1,
      disclose: 1,
      eligible: 0,
    });
    expect(saved).not.toMatch(/J20|J18|폐렴|기관지염|테스트병원/);
  });

  it("상품 자료를 받을 수 없으면 이유를 알려 주고 고지 정리는 그대로 된다", () => {
    packState.value = undefined;
    packState.reason = "이용 기한이 지나 상품 자료를 받을 수 없어요.";
    render(<Host />);
    analyzeCsv();
    expect(
      screen.getByText("이용 기한이 지나 상품 자료를 받을 수 없어요."),
    ).toBeInTheDocument();
    expect(screen.getByText(/일반고지 3개월·5년 해당/)).toBeInTheDocument();
  });

  it("지우기를 누르면 입력과 결과가 사라진다", () => {
    render(<Host />);
    analyzeCsv();
    fireEvent.click(screen.getByRole("button", { name: "지우기" }));
    expect(screen.getByLabelText("심평원 진료 기록")).toHaveValue("");
    expect(screen.queryByText(/일반고지/)).not.toBeInTheDocument();
  });
});

let bookHook: ReturnType<
  typeof renderHook<ReturnType<typeof useBookState>, unknown>
>;
beforeEach(() => {
  bookHook = renderHook(() => useBookState());
});
const readBook = (): Book => bookHook.result.current.book!;

const pdf = vi.hoisted(() => ({ calls: [] as (string | undefined)[] }));
vi.mock("./hiraPdf", () => {
  class PdfPasswordError extends Error {}
  const g = (text: string, x: number, y: number) =>
    [...text].map((s, i) => ({ s, x: x + i * 5, y, w: 5, h: 10 }));
  return {
    PdfPasswordError,
    readPdfPages: async (_file: File, password?: string) => {
      pdf.calls.push(password);
      if (password !== "pw") throw new PdfPasswordError();
      return [
        {
          items: [
            ...g("진료시작일", 20, 700),
            ...g("병·의원(약국)", 100, 700),
            ...g("주상병코드", 200, 700),
            ...g("상병명", 280, 700),
            ...g("2026-01-05", 20, 660),
            ...g("테스트의원", 100, 660),
            ...g("AI109", 200, 660),
            ...g("고혈압", 280, 660),
          ],
        },
      ];
    },
  };
});

describe("심평원 PDF 불러오기", () => {
  it("비밀번호가 걸린 PDF 는 비밀번호를 물어 열고, 열고 나면 입력란을 치운다", async () => {
    render(<DisclosureScreen plannerName="홍길동" />);
    consent();
    const file = new File(["%PDF"], "기록.pdf", { type: "application/pdf" });
    await act(async () => {
      fireEvent.change(screen.getByLabelText("심평원 파일"), {
        target: { files: [file] },
      });
    });
    const input = await screen.findByLabelText("PDF 비밀번호");
    fireEvent.change(input, { target: { value: "pw" } });
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "열기" }));
    });
    expect(await screen.findByText(/PDF 에서 1줄을 읽었어요/)).toBeTruthy();
    expect(screen.queryByLabelText("PDF 비밀번호")).toBeNull();
    expect(screen.getByText("요약")).toBeTruthy();
    expect(pdf.calls).toEqual([undefined, "pw"]);
  });
});
