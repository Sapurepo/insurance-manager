"use client";

import { Button } from "@insurance/ui";

import { useGreeting } from "@/features/greeting/hooks/useGreeting";
import { toast } from "@/stores/toastStore";

export default function HomePage() {
  const { data, isLoading } = useGreeting();

  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
      <h1 className="text-3xl font-bold">보험 고객 관리</h1>

      <p className="text-neutral-600">
        {isLoading ? "불러오는 중…" : (data?.message ?? "데이터 없음")}
      </p>

      <div className="flex gap-3">
        <Button
          variant="primary"
          onClick={() => toast.success("토스트가 동작합니다.")}
        >
          토스트 띄우기
        </Button>
        <Button variant="outline" onClick={() => toast.error("에러 토스트")}>
          에러 토스트
        </Button>
      </div>

      <p className="text-xs text-neutral-400">
        이 화면은 MSW + TanStack Query + apiClient + 공유 UI 패키지가 모두
        연결됐는지 확인하는 스캐폴드 홈입니다.
      </p>
    </main>
  );
}
