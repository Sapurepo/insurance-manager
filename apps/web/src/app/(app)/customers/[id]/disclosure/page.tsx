"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { useMe } from "@/features/auth/hooks/useMe";
import { useBook } from "@/features/book/useBook";
import { DisclosureScreen } from "@/features/disclosure/components/disclosureScreen";

export default function CustomerDisclosurePage() {
  const { id } = useParams<{ id: string }>();
  const { data: me } = useMe();
  const customer = useBook().customers[id];

  if (!customer) {
    return (
      <p className="text-b3-r text-body">
        고객을 찾을 수 없어요.{" "}
        <Link href="/customers" className="text-primary hover:underline">
          고객 목록으로
        </Link>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/customers/${id}`}
        className="text-b4-m text-primary self-start hover:underline"
      >
        ← {customer.name} 님 화면으로
      </Link>
      {/* 고객이 바뀌면 앞 고객의 진료 기록이 남지 않게 화면을 새로 만든다. */}
      <DisclosureScreen
        key={id}
        customer={customer}
        plannerName={me?.name ?? ""}
      />
    </div>
  );
}
