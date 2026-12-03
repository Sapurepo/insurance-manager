import { act, fireEvent, render, screen, within } from "@testing-library/react";

import CustomerPage from "@/app/(app)/customers/[id]/page";
import AppLayout from "@/app/(app)/layout";
import CustomersPage from "@/app/(app)/customers/page";
import DashboardPage from "@/app/(app)/page";
import { saveContract, saveCustomer } from "./actions";
import { type Book, emptyBook } from "./book";
import { todayKst } from "@insurance/domain/dates";
import { connectDrive, resetBookStore, setWritable } from "./store";
import type { BookFile } from "./sync";

// 화면을 눈으로 볼 수 없는 환경이라, 가명 장부로 주요 화면을 실제로 그려 보고 핵심 동작을 확인한다.
const drive = vi.hoisted(() => ({ text: null as string | null, version: 1 }));
const nav = vi.hoisted(() => ({ id: "c1", replace: vi.fn(), push: vi.fn() }));

vi.mock("./googleToken", () => ({
  requestDriveToken: vi.fn(async () => ({
    value: "t",
    expiresAt: Date.now() + 3600_000,
  })),
}));
vi.mock("./driveFiles", async (orig) => ({
  ...(await orig<typeof import("./driveFiles")>()),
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
// 고객 링크는 서버 조회가 필요해 여기서는 빼고, features/share 테스트에서 따로 본다.
vi.mock("@/features/share/components/sharePanel", () => ({
  SharePanel: () => null,
}));
vi.mock("@/features/share/components/sentLinks", () => ({
  SentLinks: () => null,
}));
vi.mock("@/features/share/api", () => ({ revokeShare: vi.fn() }));
vi.mock("next/navigation", () => ({
  useParams: () => ({ id: nav.id }),
  useRouter: () => ({ replace: nav.replace, push: nav.push }),
  usePathname: () => "/customers",
}));
const access = vi.hoisted(() => ({ canWrite: true, status: "trial" }));
vi.mock("@/features/auth/hooks/useMe", () => ({
  useMe: () => ({
    data: {
      email: "p@example.com",
      name: "홍길동 설계사",
      isAdmin: false,
      access: {
        status: access.status,
        trialEndsAt: "2099-01-01T00:00:00Z",
        activeUntil: null,
        daysLeft: 3,
        canWrite: access.canWrite,
      },
    },
  }),
}));
vi.mock("@/features/auth/hooks/useLogout", () => ({
  useLogout: () => ({ mutate: vi.fn() }),
}));
vi.mock("@/features/auth/hooks/useBilling", () => ({
  useBilling: () => ({
    data: { bankAccount: "가상은행 000", contact: "채널", monthlyPrice: 30000 },
  }),
}));

const NOW = "2026-01-01T00:00:00Z";

function seed(): Book {
  let book = saveCustomer(
    emptyBook(),
    "c1",
    { name: "김가나", birthDate: "1985-03-04", phone: "010-0000-0000" },
    NOW,
  );
  book = saveCustomer(book, "c2", { name: "이다라" }, NOW);
  book = saveContract(
    book,
    "k1",
    {
      customerId: "c1",
      insurer: "가상손보",
      productName: "가상 건강보험",
      status: "유지",
      monthlyPremium: 80_000,
      startDate: "2020-05-01",
      coverages: [
        { name: "일반암 진단비", amount: 20_000_000 },
        { name: "질병 입원일당", amount: 30_000 },
        { name: "상해 1~4종 수술비(시술포함)", amount: 200_000 },
      ],
    },
    NOW,
  );
  return saveContract(
    book,
    "k2",
    {
      customerId: "c1",
      insurer: "가상생명",
      productName: "가상 암보험",
      status: "가입 예정",
      monthlyPremium: 60_000,
      coverages: [{ name: "일반암 진단비", amount: 30_000_000 }],
    },
    NOW,
  );
}

beforeAll(() => {
  // jsdom 에 없는 브라우저 기능(애니메이션 컴포넌트가 쓴다).
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
  }));
  Element.prototype.scrollTo ??= () => {};
  const svg = SVGElement.prototype as unknown as Record<string, unknown>;
  svg.getTotalLength ??= () => 0;
  svg.getPointAtLength ??= () => ({ x: 0, y: 0 });
});

beforeEach(async () => {
  resetBookStore();
  nav.id = "c1";
  nav.replace.mockClear();
  drive.text = JSON.stringify(seed());
  drive.version = 1;
  setWritable(true);
  await act(() => connectDrive("client", "p@example.com"));
});

describe("화면 스모크", () => {
  it("대시보드 — 숫자와 오늘 연락할 고객(30일 연락 없음)이 보인다", () => {
    render(<DashboardPage />);
    expect(screen.getByText("오늘 연락할 고객")).toBeInTheDocument();
    expect(screen.getByText("유지 중인 계약")).toBeInTheDocument();
    // 2026-01-01 에 만든 고객이라 오늘 기준 30일 넘게 연락이 없다.
    if (todayKst() >= "2026-01-31") {
      expect(screen.getAllByText("멘트 복사").length).toBeGreaterThan(0);
    }
  });

  it("고객 목록 — 검색으로 줄어들고 유지 계약 요약이 보인다", () => {
    render(<CustomersPage />);
    expect(
      screen.getByRole("heading", { name: "고객 2명" }),
    ).toBeInTheDocument();
    expect(screen.getByText("유지 1건 · 월 8만원")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("고객 검색"), {
      target: { value: "이다" },
    });
    expect(screen.queryByText("김가나")).not.toBeInTheDocument();
    expect(screen.getByText("이다라")).toBeInTheDocument();
  });

  it("엑셀 가져오기 — 붙여넣은 표가 고객·계약으로 들어오고 결과와 건너뛴 행을 알려 준다", () => {
    render(<CustomersPage />);
    fireEvent.click(screen.getByRole("button", { name: "자료 가져오기" }));
    fireEvent.change(screen.getByLabelText("엑셀에서 복사한 내용"), {
      target: {
        value: [
          "고객명\t생년월일\t보험사\t상품명\t월보험료\t담보명\t가입금액",
          "박마바\t1990-01-02\t가상화재\t가상 운전자보험\t30000\t자동차사고 벌금\t2000만원",
          "\t\t가상화재\t이름 없는 행\t\t\t",
        ].join("\n"),
      },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "붙여넣은 내용 가져오기" }),
    );
    expect(
      screen.getByText("고객 1명 · 계약 1건 · 담보 1개"),
    ).toBeInTheDocument();
    expect(screen.getByText(/3행 — 고객명이 비어 있어요/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(
      screen.getByRole("heading", { name: "고객 3명" }),
    ).toBeInTheDocument();
    expect(screen.getByText("박마바")).toBeInTheDocument();
  });

  it("보맵 가져오기 — 보맵 파일(.json)을 올리면 고객·계약이 들어온다", async () => {
    render(<CustomersPage />);
    fireEvent.click(screen.getByRole("button", { name: "자료 가져오기" }));
    const bomapp = {
      source: "bomapp-planner",
      version: 1,
      customers: [
        {
          memberId: 9,
          name: "최사아",
          birthDate: "1979-05-06",
          gender: "F",
          policies: [
            {
              insuranceId: 501,
              insurerName: "가상손보",
              productName: "가상 종합보험",
              insuranceStatus: "정상",
              monthlyPaymentAmount: 45000,
              riders: [
                {
                  name: "상해 사망",
                  joinAmount: 100000000,
                  contractStatus: "정상",
                  isMyContract: true,
                },
              ],
            },
          ],
        },
      ],
    };
    const file = new File([JSON.stringify(bomapp)], "bomapp.json", {
      type: "application/json",
    });
    fireEvent.change(screen.getByLabelText("보맵 내보내기 파일"), {
      target: { files: [file] },
    });
    expect(
      await screen.findByText("고객 1명 · 계약 1건 · 담보 1개"),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "확인" }));
    expect(screen.getByText("최사아")).toBeInTheDocument();
  });

  it("고객 상세 — 보장분석 합계와 리모델링 비교(가입 예정 반영)가 계산돼 보인다", () => {
    render(<CustomerPage />);
    expect(screen.getByRole("heading", { name: "김가나" })).toBeInTheDocument();
    expect(screen.getByText(/보험나이/)).toBeInTheDocument();

    const coverage = screen
      .getByRole("heading", { name: /보장분석/ })
      .closest("section")!;
    expect(within(coverage).getByText("2,000만원")).toBeInTheDocument();

    const remodel = screen
      .getByRole("heading", { name: /리모델링 비교/ })
      .closest("section")!;
    expect(
      within(remodel).getByText(/월 보험료 8만원 → 14만원/),
    ).toBeInTheDocument();
    expect(within(remodel).getByText("증가 +3,000만원")).toBeInTheDocument();
  });

  it("고객 상세 — 해지로 보기를 누르면 비교표가 바뀌고 드라이브에 저장된다", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    render(<CustomerPage />);
    fireEvent.click(
      screen.getByRole("button", { name: "비교에서 해지로 보기" }),
    );
    const remodel = screen
      .getByRole("heading", { name: /리모델링 비교/ })
      .closest("section")!;
    expect(
      within(remodel).getByText(/월 보험료 8만원 → 6만원/),
    ).toBeInTheDocument();
    expect(within(remodel).getAllByText(/삭제/).length).toBeGreaterThan(0);
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect((JSON.parse(drive.text!) as Book).contracts.k1!.remodel).toBe(
      "해지",
    );
    vi.useRealTimers();
  });

  it("고객 상세 — 메모를 추가하면 목록에 나온다", () => {
    render(<CustomerPage />);
    fireEvent.change(screen.getByLabelText("메모"), {
      target: { value: "실손 문의" },
    });
    fireEvent.click(
      within(
        screen.getByRole("heading", { name: "메모" }).closest("section")!,
      ).getByRole("button", { name: "추가" }),
    );
    expect(screen.getByText("실손 문의")).toBeInTheDocument();
  });

  it("레이아웃 — 메뉴(사이드바·하단 탭)·알림 벨·이용 상태가 보이고 안쪽 화면을 그린다", () => {
    render(
      <AppLayout>
        <p>안쪽 화면</p>
      </AppLayout>,
    );
    expect(screen.getByText("안쪽 화면")).toBeInTheDocument();
    expect(screen.getByText("무료체험 3일 남음")).toBeInTheDocument();
    expect(
      screen.getAllByRole("link", { name: "고객" }).length,
    ).toBeGreaterThanOrEqual(2);
    expect(
      screen.getByRole("button", { name: /오늘 연락할 고객/ }),
    ).toBeInTheDocument();
  });

  it("레이아웃 — 만료면 읽기 전용 안내와 입금 계좌를 보여 준다", () => {
    Object.assign(access, { canWrite: false, status: "expired" });
    render(
      <AppLayout>
        <p>안쪽 화면</p>
      </AppLayout>,
    );
    expect(screen.getByText(/이용 기한이 끝나 읽기만/)).toBeInTheDocument();
    expect(screen.getByText(/입금 계좌 가상은행 000/)).toBeInTheDocument();
    Object.assign(access, { canWrite: true, status: "trial" });
  });

  it("계약 서랍 — 담보 화면을 다녀와도 입력한 계약 정보가 남는다", () => {
    render(<CustomerPage />);
    fireEvent.click(screen.getByRole("button", { name: "계약 추가" }));
    fireEvent.change(screen.getByLabelText("보험사"), {
      target: { value: "가상화재" },
    });
    fireEvent.click(screen.getByRole("button", { name: "담보 0개 편집" }));
    fireEvent.change(screen.getByLabelText("담보 이름"), {
      target: { value: "상해 수술비" },
    });
    fireEvent.change(screen.getByLabelText("가입금액(만원)"), {
      target: { value: "30" },
    });
    fireEvent.click(screen.getByRole("button", { name: "담보 추가" }));
    fireEvent.click(
      screen.getByRole("button", { name: "계약 정보로 돌아가기" }),
    );
    expect(screen.getByLabelText("보험사")).toHaveValue("가상화재");
    expect(
      screen.getByRole("button", { name: "담보 1개 편집" }),
    ).toBeInTheDocument();
  });

  it("담보 수정 — 종별 세부 금액을 직접 넣으면 종별 합계에 들어가고, 지운 담보는 빠진다", () => {
    render(<CustomerPage />);
    const coverage = () =>
      screen.getByRole("heading", { name: /보장분석/ }).closest("section")!;
    // 처음에는 구간만 적힌 담보라 일반 "수술" 에 20만원으로 들어 있다.
    expect(
      within(coverage()).getByRole("row", { name: /^수술 20만원/ }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "수정" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "담보 3개 편집" }));
    fireEvent.click(
      screen.getByRole("button", { name: "상해 1~4종 수술비(시술포함) 수정" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "종별 칸 만들기" }));
    fireEvent.change(screen.getByLabelText("세부 1 금액(만원)"), {
      target: { value: "10" },
    });
    fireEvent.change(screen.getByLabelText("세부 2 금액(만원)"), {
      target: { value: "30" },
    });
    expect(screen.getByLabelText("세부 2 분야")).toHaveValue("수술 2종");
    fireEvent.click(screen.getByRole("button", { name: "담보 목록으로" }));
    expect(screen.getByText(/1종 10만원 · 2종 30만원/)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "계약 정보로 돌아가기" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "저장" }));

    expect(
      within(coverage()).getByRole("row", { name: /^수술 1종 10만원/ }),
    ).toBeInTheDocument();
    expect(
      within(coverage()).getByRole("row", { name: /^수술 2종 30만원/ }),
    ).toBeInTheDocument();
    expect(
      within(coverage()).queryByRole("row", { name: /^수술 20만원/ }),
    ).not.toBeInTheDocument();
  });

  it("없는 고객이면 안내와 목록 링크를 보여 준다", () => {
    nav.id = "nope";
    render(<CustomerPage />);
    expect(screen.getByText(/고객을 찾을 수 없어요/)).toBeInTheDocument();
  });
});
