import { buttonVariants, cn } from "@insurance/ui";

import { GOOGLE_LOGIN_URL } from "@/features/auth/api";

const ERRORS: Record<string, string> = {
  denied: "로그인이 취소됐거나 확인하지 못했어요. 다시 시도해 주세요.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const { error } = await searchParams;
  const message = error ? (ERRORS[error] ?? ERRORS.denied) : null;

  return (
    <main className="flex min-h-dvh items-center justify-center bg-gray-50 px-5">
      <section className="flex w-full max-w-[400px] flex-col gap-6 rounded-xl bg-white p-8 shadow-sm">
        <div className="flex flex-col gap-2">
          <h1 className="text-h3 text-title">보험 고객 관리</h1>
          <p className="text-b3-r text-body">
            구글 계정으로 시작하세요. 처음이면 3일 동안 무료로 써 볼 수 있어요.
          </p>
        </div>

        {message ? (
          <p
            role="alert"
            className="text-b4-m text-danger-600 bg-danger-50 rounded-md px-3 py-2"
          >
            {message}
          </p>
        ) : null}

        <a
          href={GOOGLE_LOGIN_URL}
          className={cn(
            buttonVariants({ variant: "primary", size: "lg" }),
            "w-full",
          )}
        >
          Google 계정으로 시작하기
        </a>

        <p className="text-caption1-r text-disabled">
          고객 정보는 내 구글 드라이브에만 저장되고, 이 서비스 서버로 보내지
          않아요.
        </p>
      </section>
    </main>
  );
}
