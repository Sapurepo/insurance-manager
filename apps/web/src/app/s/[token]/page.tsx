"use client";

import { Button } from "@insurance/ui";
import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";

import { ShareView } from "@/features/share/components/shareView";
import { unseal } from "@/features/share/crypto";
import { SHARE_SCHEMA, type ShareSnapshot } from "@/features/share/snapshot";

const GONE = "링크가 만료됐거나 없어요. 담당 설계사에게 다시 요청해 주세요.";

/** 고객이 로그인 없이 여는 화면. 암호문을 받아 주소의 `#` 뒤 열쇠로 이 기기에서 푼다. */
export default function SharePage() {
  const { token } = useParams<{ token: string }>();
  const { data, error, isLoading } = useQuery({
    queryKey: ["share", token],
    queryFn: async (): Promise<ShareSnapshot> => {
      const res = await fetch(
        `/api/public/shares/${encodeURIComponent(token)}`,
      );
      if (!res.ok) throw new Error(GONE);
      const { cipher } = (await res.json()) as { cipher: string };
      const snapshot = (await unseal(
        cipher,
        window.location.hash.slice(1),
      ).catch(() => {
        throw new Error("주소가 잘렸어요. 받은 링크 전체를 다시 눌러 주세요.");
      })) as ShareSnapshot;
      if (snapshot.schema !== SHARE_SCHEMA) throw new Error(GONE);
      return snapshot;
    },
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  return (
    <main className="min-h-dvh bg-gray-50 print:bg-white">
      <div className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-8">
        {isLoading ? (
          <p className="text-b3-r text-disabled">불러오는 중…</p>
        ) : error || !data ? (
          <p className="text-b3-r text-body rounded-2xl bg-white p-6 shadow-xs">
            {error?.message ?? GONE}
          </p>
        ) : (
          <>
            <ShareView snapshot={data} />
            <Button
              variant="grayLine"
              size="lg"
              className="self-start print:hidden"
              onClick={() => window.print()}
            >
              PDF 로 저장·인쇄
            </Button>
          </>
        )}
      </div>
    </main>
  );
}
