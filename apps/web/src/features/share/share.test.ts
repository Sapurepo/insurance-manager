import { saveContract, saveCustomer } from "@/features/book/actions";
import { type Book, emptyBook } from "@/features/book/book";
import { seal, unseal } from "./crypto";
import { LEGAL_NOTICES } from "./notice";
import { buildSnapshot, plannerComplete, type SharePlanner } from "./snapshot";

const NOW = "2026-01-01T00:00:00.000Z";
const PLANNER: SharePlanner = {
  name: "홍길동",
  affiliation: "가상GA",
  phone: "010-0000-0000",
  complianceNo: "준법-2026-0001",
  complianceUntil: "2027-12-31",
};

function fixture(): Book {
  let b = emptyBook();
  b = saveCustomer(
    b,
    "c1",
    {
      name: "김가나",
      phone: "010-1111-2222",
      birthDate: "1985-03-04",
      note: "비밀 메모",
    },
    NOW,
  );
  const contract = (
    id: string,
    status: "유지" | "가입 예정" | "해지",
    extra = {},
  ) =>
    (b = saveContract(
      b,
      id,
      {
        customerId: "c1",
        insurer: "가상손해보험",
        productName: `상품 ${id}`,
        status,
        monthlyPremium: 50_000,
        policyNumber: "L999",
        holderName: "김부모",
        beneficiaryName: "박수익",
        coverages: [
          { name: "일반암 진단비", amount: 30_000_000 },
          { name: "끝난 담보", amount: 1, ended: true },
        ],
        ...extra,
      },
      NOW,
    ));
  contract("k1", "유지");
  contract("k2", "해지");
  contract("k3", "가입 예정");
  return b;
}

describe("고객용 스냅샷 (G-4)", () => {
  const snap = buildSnapshot(fixture(), "c1", PLANNER, "2026-12-03");

  it("정해진 칸만 담는다 — 칸이 늘면 이 테스트를 의도적으로 고쳐야 한다", () => {
    expect(Object.keys(snap).sort()).toEqual([
      "contracts",
      "createdAt",
      "customerName",
      "planner",
      "remodel",
      "schema",
      "totals",
    ]);
    expect(Object.keys(snap.contracts[0]!).sort()).toEqual([
      "coverages",
      "insurer",
      "monthlyPremium",
      "productName",
      "status",
    ]);
    expect(Object.keys(snap.contracts[0]!.coverages[0]!).sort()).toEqual([
      "amount",
      "name",
    ]);
    expect(Object.keys(snap.planner).sort()).toEqual([
      "affiliation",
      "complianceNo",
      "complianceUntil",
      "name",
      "phone",
    ]);
  });

  it("고객 연락처·생년월일·메모·증권번호·계약자·수익자는 나가지 않는다", () => {
    const text = JSON.stringify(snap);
    for (const secret of [
      "010-1111-2222",
      "1985-03-04",
      "비밀 메모",
      "L999",
      "김부모",
      "박수익",
    ])
      expect(text).not.toContain(secret);
  });

  it("유지·가입 예정 계약만, 끝난 담보는 빼고 담는다", () => {
    expect(snap.contracts.map((c) => c.status).sort()).toEqual([
      "가입 예정",
      "유지",
    ]);
    expect(snap.contracts[0]!.coverages).toEqual([
      { name: "일반암 진단비", amount: 30_000_000 },
    ]);
    expect(snap.totals).toEqual([{ category: "암 진단", amount: 30_000_000 }]);
  });

  it("법정 고지 칸이 하나라도 비면 보낼 수 없다 (G-15)", () => {
    expect(plannerComplete(PLANNER)).toBe(true);
    expect(plannerComplete({ ...PLANNER, complianceNo: " " })).toBe(false);
    expect(LEGAL_NOTICES.join(" ")).toMatch(
      /모집종사자 개인의 의견.*기존 보험계약을 해지.*예금자보호법/,
    );
  });
});

describe("암호화", () => {
  it("잠근 것은 같은 열쇠로만 풀리고, 암호문에 내용이 보이지 않는다", async () => {
    const { cipher, key } = await seal({ name: "김가나" });
    expect(cipher).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(atob(cipher.replace(/-/g, "+").replace(/_/g, "/"))).not.toContain(
      "김가나",
    );
    expect(await unseal(cipher, key)).toEqual({ name: "김가나" });
    const other = await seal({});
    await expect(unseal(cipher, other.key)).rejects.toThrow();
  });
});
