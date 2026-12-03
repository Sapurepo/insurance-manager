"use client";

import { Button, cn } from "@insurance/ui";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useLogout } from "@/features/auth/hooks/useLogout";
import { useMe } from "@/features/auth/hooks/useMe";

const NAV = [
  { href: "/", label: "구독자" },
  { href: "/uw-pack", label: "상품 자료" },
  { href: "/settings", label: "입금 안내 설정" },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { data: me } = useMe();
  const logout = useLogout();
  const pathname = usePathname();

  if (!me)
    return <div className="text-b3-r text-disabled p-10">불러오는 중…</div>;

  return (
    <div className="min-h-dvh bg-gray-50">
      <header className="bg-white shadow-sm">
        <div className="page-gutter flex h-16 items-center gap-6">
          <span className="text-h5 text-title">판매자 관리</span>
          <nav className="mr-auto flex gap-4">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={pathname === n.href ? "page" : undefined}
                className={cn(
                  "text-ele2-m text-body hover:text-title",
                  pathname === n.href && "text-ele2-b text-primary",
                )}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <span className="text-b4-m text-body hidden sm:inline">
            {me.email}
          </span>
          <Button variant="grayLine" size="md" onClick={() => logout.mutate()}>
            로그아웃
          </Button>
        </div>
      </header>
      <main className="page-gutter py-10">
        {me.isAdmin ? (
          children
        ) : (
          <p className="text-b3-m text-danger-600">
            판매자로 등록된 계정이 아니에요. 로그아웃한 뒤 판매자 계정으로 다시
            로그인해 주세요.
          </p>
        )}
      </main>
    </div>
  );
}
