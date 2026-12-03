import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
} from "@testing-library/react";

import { saveContract, saveCustomer } from "@/features/book/actions";
import { emptyBook } from "@/features/book/book";
import {
  loadPreviewBook,
  resetBookStore,
  useBookState,
} from "@/features/book/store";
import { SharePanel } from "./components/sharePanel";
import { unseal } from "./crypto";
import type { ShareSnapshot } from "./snapshot";

const api = vi.hoisted(() => ({
  created: [] as { cipher: string; days: number }[],
  revoked: [] as string[],
}));
vi.mock("./api", () => ({
  SHARES_KEY: ["shares"],
  useShares: () => ({ data: [] }),
  createShare: async (cipher: string, days: number) => {
    api.created.push({ cipher, days });
    return {
      id: "server-1",
      token: "T".repeat(48),
      createdAt: "2026-12-03T00:00:00.000Z",
      expiresAt: "2099-01-01T00:00:00.000Z",
      revokedAt: null,
      viewCount: 0,
      firstViewedAt: null,
      lastViewedAt: null,
    };
  },
  reissueShare: vi.fn(),
  revokeShare: async (id: string) => void api.revoked.push(id),
}));

const NOW = "2026-01-01T00:00:00.000Z";

function open() {
  let b = saveCustomer(emptyBook(), "c1", { name: "김가나" }, NOW);
  b = saveContract(
    b,
    "k1",
    {
      customerId: "c1",
      insurer: "가상손해보험",
      productName: "건강보험",
      status: "유지",
      monthlyPremium: 50_000,
      coverages: [{ name: "일반암 진단비", amount: 30_000_000 }],
    },
    NOW,
  );
  loadPreviewBook(b);
  const writeText = vi.fn<(text: string) => Promise<void>>(async () => {});
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <SharePanel customer={b.customers.c1!} plannerName="홍길동" />
    </QueryClientProvider>,
  );
  return writeText;
}

beforeEach(() => {
  resetBookStore();
  api.created.length = 0;
  api.revoked.length = 0;
});

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("고객 링크 만들기", () => {
  it("법정 고지 칸이 비었거나 확인 체크가 없으면 만들 수 없다 (G-15, G-31)", () => {
    open();
    const button = screen.getByRole("button", { name: "링크 만들고 복사" });
    expect(button).toHaveProperty("disabled", true);
    expect(screen.getByRole("checkbox")).toHaveProperty("disabled", true);
    fill("소속", "가상GA");
    fill("연락처", "010-0000-0000");
    fill("준법감시필 번호", "준법-1");
    fill("준법감시필 유효기간", "2027-12-31");
    expect(button).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("checkbox"));
    expect(button).toHaveProperty("disabled", false);
  });

  it("암호문만 서버로 가고, 보낸 내용·승인 시각·주소는 장부에 남는다 (G-30, G-31)", async () => {
    const writeText = open();
    fill("소속", "가상GA");
    fill("연락처", "010-0000-0000");
    fill("준법감시필 번호", "준법-1");
    fill("준법감시필 유효기간", "2027-12-31");
    fireEvent.click(screen.getByRole("checkbox"));
    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "링크 만들고 복사" }));
    });
    // 가짜 서버 목록이 비어 있어 열람 정보는 아직 "확인 중"이다.
    await screen.findByText(/보냄 · 확인 중/);

    expect(api.created).toHaveLength(1);
    expect(api.created[0]!.days).toBe(14);
    expect(api.created[0]!.cipher).not.toContain("김가나");

    const book = renderHook(() => useBookState()).result.current.book!;
    const [share] = Object.values(book.shares);
    expect(share).toMatchObject({
      customerId: "c1",
      serverId: "server-1",
      expiresAt: "2099-01-01T00:00:00.000Z",
    });
    expect(share!.approvedAt).toBeTruthy();
    expect((share!.snapshot as ShareSnapshot).customerName).toBe("김가나");

    // 복사된 주소의 # 뒤 열쇠로 서버에 간 암호문이 풀린다.
    const url = writeText.mock.calls[0]![0] as string;
    expect(url).toContain(`/s/${"T".repeat(48)}#`);
    expect(url.endsWith(share!.path!)).toBe(true);
    const opened = (await unseal(
      api.created[0]!.cipher,
      url.split("#")[1]!,
    )) as ShareSnapshot;
    expect(opened.customerName).toBe("김가나");
    expect(opened.planner.complianceNo).toBe("준법-1");
  });
});
